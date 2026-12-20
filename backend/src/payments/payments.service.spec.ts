import * as crypto from 'crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentsService } from './payments.service';

describe('PaymentsService security & iOS separation', () => {
  const webhookSecret = 'super-secret-papi-key';

  function createService(overrides?: {
    paymentModel?: any;
    userModel?: any;
    notificationsService?: any;
    webhookSecret?: string;
  }) {
    const paymentModel = overrides?.paymentModel || {
      findOne: jest.fn(),
      findOneAndUpdate: jest.fn(),
      findById: jest.fn(),
      find: jest.fn(),
    };
    const userModel = overrides?.userModel || {
      findById: jest.fn(),
      findOne: jest.fn(),
      findByIdAndUpdate: jest.fn(),
    };
    const configService = {
      get: (key: string) => {
        if (key === 'PAPI_WEBHOOK_SECRET') {
          return overrides?.webhookSecret !== undefined
            ? overrides.webhookSecret
            : webhookSecret;
        }
        if (key === 'PAPI_API_KEY') return 'test-papi-key';
        return undefined;
      },
    } as unknown as ConfigService;
    const notificationsService = overrides?.notificationsService || {
      createAndSend: jest.fn().mockResolvedValue(undefined),
    };

    return {
      service: new PaymentsService(
        paymentModel,
        userModel,
        configService,
        notificationsService,
      ),
      paymentModel,
      userModel,
      notificationsService,
    };
  }

  it('rejects Papi webhooks with missing or invalid HMAC signatures', async () => {
    const { service } = createService();
    const rawBody = JSON.stringify({ reference: 'TG-SUB-1', paymentStatus: 'PAID' });

    await expect(
      service.handlePapiWebhook(rawBody, undefined, {
        reference: 'TG-SUB-1',
        paymentStatus: 'PAID',
      }),
    ).rejects.toThrow(UnauthorizedException);

    await expect(
      service.handlePapiWebhook(rawBody, 'deadbeef', {
        reference: 'TG-SUB-1',
        paymentStatus: 'PAID',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('accepts valid HMAC-SHA256 signature (including sha256= prefix) and prevents double-confirmation', async () => {
    const paymentDoc: any = {
      _id: 'pay-1',
      ref: 'TG-AST-1',
      user: '507f1f77bcf86cd799439011',
      amount: 3000,
      status: 'pending',
      category: 'agency_assistance',
      assistancePlanId: 'assistance_24h',
      assistanceDurationHours: 24,
      save: jest.fn().mockResolvedValue(undefined),
    };

    const paymentModel = {
      findOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(paymentDoc),
      }),
      // Simulate concurrent confirmation: first call returns null (already claimed)
      findOneAndUpdate: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      }),
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            ...paymentDoc,
            status: 'confirmed',
          }),
        }),
      }),
    };

    const userModel = {
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({ _id: '507f1f77bcf86cd799439011' }),
        }),
      }),
      findByIdAndUpdate: jest.fn(),
    };

    const { service, notificationsService } = createService({
      paymentModel,
      userModel,
    });

    const payload = { reference: 'TG-AST-1', paymentStatus: 'PAID' };
    const rawBody = JSON.stringify(payload);
    const validSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody, 'utf8')
      .digest('hex');

    const res = await service.handlePapiWebhook(
      rawBody,
      `sha256=${validSig}`,
      payload,
    );

    expect(res).toEqual({ received: true, status: 'confirmed' });
    // Because findOneAndUpdate returned null (already confirmed), user expiry was NOT double-extended
    expect(userModel.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(notificationsService.createAndSend).not.toHaveBeenCalled();
  });

  it('keeps iOS assistance expiry strictly separate from web subscription expiry in getUserWallet', async () => {
    const subExpiry = new Date('2027-01-01T00:00:00.000Z');
    const userModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({
              _id: '507f1f77bcf86cd799439011',
              username: 'Tester',
              phone: '0341234567',
              hasAllContactsUnlocked: false,
              subscriptionExpiresAt: subExpiry,
              subscriptionPlanLabel: '3 jours',
              assistanceExpiresAt: null,
              assistancePlanLabel: null,
            }),
          }),
        }),
      }),
    };
    const paymentModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      }),
    };

    const { service } = createService({ paymentModel, userModel });
    const wallet = await service.getUserWallet('507f1f77bcf86cd799439011');

    expect(wallet.subscriptionExpiresAt).toEqual(subExpiry);
    expect(wallet.subscriptionPlanLabel).toBe('3 jours');
    expect(wallet.assistanceExpiresAt).toBeNull();
    expect(wallet.assistancePlanLabel).toBeNull();
  });

  it('initiates Direct Mobile Money USSD Push via POST /v1/payments and validates Orange temporaryCode', async () => {
    const savedDocs: any[] = [];
    const MockPaymentModel: any = jest.fn().mockImplementation((doc) => {
      const instance = {
        ...doc,
        _id: 'pay-direct-1',
        save: jest.fn().mockResolvedValue(undefined),
      };
      savedDocs.push(instance);
      return instance;
    });

    const userModel = {
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '507f1f77bcf86cd799439011',
          username: 'Jean Rakoto',
          phone: '0341234567',
        }),
      }),
    };

    const { service } = createService({
      paymentModel: MockPaymentModel,
      userModel,
    });

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          payment: {
            paymentStatus: 'PENDING',
            paymentMethod: 'MVOLA',
            notificationToken: 'tok-mvola-1',
          },
        },
      }),
    }) as any;

    try {
      const res = await service.createSubscriptionPaymentLink({
        userId: '507f1f77bcf86cd799439011',
        planId: 'plan_3d',
        paymentMethod: 'MVOLA',
        payerPhone: '034 12 345 67',
      });

      expect(res.success).toBe(true);
      expect(res.mode).toBe('direct');
      expect(res.status).toBe('pending');
      expect(res.operator).toBe('mvola');
      expect(global.fetch).toHaveBeenCalledWith(
        'https://app.papi.mg/engine/api/v1/payments',
        expect.objectContaining({
          method: 'POST',
        }),
      );

      // Orange Money without temporaryCode must throw BadRequestException
      await expect(
        service.createSubscriptionPaymentLink({
          userId: '507f1f77bcf86cd799439011',
          planId: 'plan_3d',
          paymentMethod: 'ORANGE_MONEY',
          payerPhone: '0321234567',
        }),
      ).rejects.toThrow(BadRequestException);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('allows admin to approve a confirmed iOS agency_assistance payment and unlock user contacts', async () => {
    const paymentId = '507f1f77bcf86cd799439022';
    const userId = '507f1f77bcf86cd799439011';
    const adminId = '507f1f77bcf86cd799439099';

    const claimedDoc: any = {
      _id: paymentId,
      ref: 'TG-AST-IOS1',
      user: userId,
      category: 'agency_assistance',
      status: 'confirmed',
      assistancePlanId: 'assistance_3d',
      assistanceDurationHours: 72,
      adminActivationStatus: 'approved',
      save: jest.fn().mockResolvedValue(undefined),
    };

    const paymentModel = {
      findById: jest
        .fn()
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue({
            ...claimedDoc,
            adminActivationStatus: 'pending',
          }),
        })
        .mockReturnValueOnce({
          populate: jest.fn().mockReturnValue({
            populate: jest.fn().mockReturnValue({
              lean: jest.fn().mockReturnValue({
                exec: jest.fn().mockResolvedValue(claimedDoc),
              }),
            }),
          }),
        }),
      findOneAndUpdate: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(claimedDoc),
      }),
    };

    const userModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({
              _id: userId,
              username: 'iOS User',
              phone: '0341122334',
              subscriptionExpiresAt: null,
            }),
          }),
        }),
      }),
      findByIdAndUpdate: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({
              _id: userId,
              username: 'iOS User',
              subscriptionPlanLabel: '3 jours',
            }),
          }),
        }),
      }),
    };

    const { service, notificationsService } = createService({
      paymentModel,
      userModel,
    });

    const beforeMs = Date.now();
    const result = await service.approveIosAssistancePayment(
      paymentId,
      adminId,
      { note: 'Vérifié MVola' },
    );

    expect(result.success).toBe(true);
    expect(result.subscriptionPlanLabel).toBe('3 jours');
    expect(result.subscriptionExpiresAt.getTime()).toBeGreaterThanOrEqual(
      beforeMs + 72 * 3600 * 1000 - 1000,
    );
    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      userId,
      {
        $set: {
          subscriptionExpiresAt: expect.any(Date),
          subscriptionPlanLabel: '3 jours',
        },
      },
      { new: true },
    );
    expect(notificationsService.createAndSend).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        data: expect.objectContaining({
          type: 'subscription_activated',
          ref: 'TG-AST-IOS1',
        }),
      }),
    );
  });

  it('blocks admin approval if iOS payment is not confirmed by Papi yet', async () => {
    const paymentId = '507f1f77bcf86cd799439023';
    const paymentModel = {
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: paymentId,
          category: 'agency_assistance',
          status: 'pending',
          adminActivationStatus: null,
        }),
      }),
    };

    const { service } = createService({ paymentModel });

    await expect(
      service.approveIosAssistancePayment(
        paymentId,
        '507f1f77bcf86cd799439099',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows admin to reject a pending iOS assistance payment without unlocking contacts', async () => {
    const paymentId = '507f1f77bcf86cd799439024';
    const paymentDoc: any = {
      _id: paymentId,
      category: 'agency_assistance',
      status: 'confirmed',
      assistancePlanId: 'assistance_24h',
      assistanceDurationHours: 24,
      adminActivationStatus: 'pending',
      save: jest.fn().mockResolvedValue(undefined),
    };

    const paymentModel = {
      findById: jest
        .fn()
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue(paymentDoc),
        })
        .mockReturnValueOnce({
          populate: jest.fn().mockReturnValue({
            populate: jest.fn().mockReturnValue({
              lean: jest.fn().mockReturnValue({
                exec: jest.fn().mockResolvedValue(paymentDoc),
              }),
            }),
          }),
        }),
    };

    const { service, userModel } = createService({ paymentModel });

    const result = await service.rejectIosAssistancePayment(
      paymentId,
      '507f1f77bcf86cd799439099',
      { note: 'Doublon' },
    );

    expect(result.success).toBe(true);
    expect(paymentDoc.adminActivationStatus).toBe('rejected');
    expect(paymentDoc.adminNote).toBe('Doublon');
    expect(userModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });
});
