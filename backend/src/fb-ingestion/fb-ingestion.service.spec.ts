import { BrightDataSnapshotTimeoutError } from './fb-brightdata.service';
import { FbIngestionService } from './fb-ingestion.service';

function createChainableQuery<T>(result: T) {
  return {
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(result),
  };
}

describe('FbIngestionService background job tracking & recovery', () => {
  function createHarness(initialConfig: Record<string, any> = {}) {
    let storedConfig: Record<string, any> = {
      key: 'default',
      isLive: false,
      pollIntervalMinutes: 30,
      onlyActiveHours: true,
      activeHourStart: 6,
      activeHourEnd: 22,
      geminiModel: 'gemini-3.5-flash-lite',
      lastPollStatus: 'idle',
      lastPollPhase: 'idle',
      lastPollMessage: null,
      lastRunProgress: null,
      lastError: null,
      backfillJob: null,
      ...initialConfig,
    };

    const configModel: any = {
      findOne: jest.fn(() => ({
        lean: jest.fn().mockImplementation(async () => storedConfig),
        ...storedConfig,
        then: (resolve: (val: any) => void) => resolve(storedConfig),
      })),
      updateOne: jest.fn(async (_filter: any, update: any) => {
        if (update?.$set) {
          storedConfig = { ...storedConfig, ...update.$set };
        }
        return { modifiedCount: 1 };
      }),
    };

    const groupModel: any = {
      countDocuments: jest.fn().mockResolvedValue(1),
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async (doc) => ({
        ...doc,
        save: jest.fn().mockResolvedValue(doc),
      })),
    };

    const propertyModel: any = {
      find: jest.fn(() => createChainableQuery([])),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };

    const candidateModel: any = {
      find: jest.fn(() => createChainableQuery([])),
    };

    const userModel: any = {
      findOne: jest.fn().mockResolvedValue({ role: 'admin' }),
    };

    const service = new FbIngestionService(
      configModel,
      groupModel,
      { findOne: jest.fn().mockResolvedValue(null), create: jest.fn() } as any,
      candidateModel,
      propertyModel,
      { findById: jest.fn() } as any,
      userModel,
      { create: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {
        isPermanentGcsUrl: jest.fn().mockReturnValue(true),
        reuploadFbAvatar: jest.fn().mockResolvedValue(null),
      } as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    return {
      service,
      getStoredConfig: () => storedConfig,
      propertyModel,
      candidateModel,
      configModel,
    };
  }

  it('recovers orphaned running scraper and backfill jobs when no in-memory job is active', async () => {
    const { service, getStoredConfig } = createHarness({
      lastPollStatus: 'running',
      lastPollPhase: 'waiting_brightdata',
      backfillJob: {
        status: 'running',
        phase: 'migrating_properties',
        message: 'Running before restart',
        current: 10,
        total: 50,
        percent: 20,
        etaSeconds: 30,
        scanned: 50,
        migratedScraped: 5,
        markedOrganic: 3,
        markedAdminManual: 2,
        avatarsPersisted: 1,
        errorCount: 0,
        lastError: null,
        startedAt: new Date(Date.now() - 180_000).toISOString(),
        finishedAt: null,
        updatedAt: new Date(Date.now() - 180_000).toISOString(),
      },
    });

    const cfg = await service.getConfig();
    expect(cfg.lastPollStatus).toBe('error');
    expect(cfg.lastPollPhase).toBe('interrupted');
    expect(cfg.lastRunProgress).toBeNull();

    const stored = getStoredConfig();
    expect(stored.backfillJob?.status).toBe('error');
    expect(stored.backfillJob?.phase).toBe('interrupted');
  });

  it('runs backfill asynchronously with per-item progress tracking and isolates single-item failures', async () => {
    const { service, getStoredConfig, propertyModel } = createHarness();
    propertyModel.find.mockReturnValue(
      createChainableQuery([
        {
          _id: 'prop-ok',
          title: 'Belle Villa Ivandry',
          origin: undefined,
          owner: { _id: 'u1', role: 'user' },
          phone1: '034 11 223 34',
        },
        {
          _id: 'prop-fail',
          title: 'Annonce Corrompue',
          origin: 'facebook_scraper',
          sources: { username: 'Test FB', avatar: 'https://fb.example/pic.jpg' },
        },
      ]),
    );

    propertyModel.updateOne.mockImplementation(async (filter: any) => {
      if (filter._id === 'prop-fail') {
        throw new Error('DB write error');
      }
      return { modifiedCount: 1 };
    });

    const startRes = await service.startBackfillInBackground();
    expect(startRes.started).toBe(true);
    expect(startRes.job.status).toBe('running');

    // Wait briefly for microtasks/background job to complete over the 2 mocked items
    await new Promise((r) => setTimeout(r, 40));

    const status = await service.getBackfillStatus();
    expect(status.status).toBe('completed');
    expect(status.percent).toBe(100);
    expect(status.current).toBe(2);
    expect(status.total).toBe(2);
    expect(status.markedOrganic).toBe(1);
    expect(status.errorCount).toBe(1);
    expect(status.lastError).toContain('Annonce Corrompue');
    expect(getStoredConfig().backfillJob?.status).toBe('completed');
  });

  it('cancels an active/stuck scraper run cleanly via cancelActiveRun()', async () => {
    const { service, getStoredConfig } = createHarness({
      lastPollStatus: 'running',
      lastPollPhase: 'waiting_brightdata',
    });

    const cfg = await service.cancelActiveRun();
    expect(cfg.lastPollStatus).toBe('idle');
    expect(cfg.lastPollPhase).toBe('cancelled');
    expect(getStoredConfig().lastRunProgress).toBeNull();
  });

  it('updates percentage progress during snapshot record pre-filtering', async () => {
    const { service, configModel } = createHarness();
    const summary = await service.processSnapshotRecords(
      'sd_test',
      [
        {
          post_id: 'p1',
          group_id: 'g1',
          group_name: 'Groupe Test',
          url: 'https://www.facebook.com/groups/g1/posts/p1/',
          content: 'Maison sans photo vidéo uniquement',
          attachments: [{ type: 'Video', url: 'https://fb.example/v.mp4' }],
        },
      ],
      true,
    );

    expect(summary.videoOnlySkipped).toBe(1);
    const progressUpdates = configModel.updateOne.mock.calls
      .map(([, u]: any[]) => u?.$set?.lastRunProgress)
      .filter(Boolean);
    expect(progressUpdates.length).toBeGreaterThanOrEqual(2);
    const finalProgress = progressUpdates[progressUpdates.length - 1];
    expect(finalProgress.percent).toBe(100);
    expect(finalProgress.current).toBe(1);
    expect(finalProgress.total).toBe(1);
    expect(finalProgress.unit).toBe('posts');
  });

  it('recomputes missingFields without bedrooms/WC/bathrooms when category changes to tsena', async () => {
    const mockCandidate: any = {
      _id: 'cand-tsena-1',
      status: 'pending',
      matchedCityId: 'city-1',
      gcsImages: [],
      extracted: {
        title: 'Box commercial à louer à Namontana',
        description: 'Box cash point 100 000 Ar',
        type: 'rent',
        houseType: 'appartement',
        rent: 100000,
        rooms: null,
        toilet: null,
        bathrooms: null,
        area: null,
        phone1: '0386349387',
      },
      missingFields: ['rooms', 'toilet', 'bathrooms', 'area'],
      save: jest.fn().mockResolvedValue(true),
    };

    const { service, candidateModel } = createHarness();
    candidateModel.findById = jest.fn().mockResolvedValue(mockCandidate);

    await service.updateCandidate('cand-tsena-1', { houseType: 'tsena' });
    expect(mockCandidate.extracted.houseType).toBe('tsena');
    expect(mockCandidate.missingFields).toEqual(['area', 'carAccess', 'motoAccess']);

    await service.updateCandidate('cand-tsena-1', { houseType: 'maison' });
    expect(mockCandidate.extracted.houseType).toBe('maison');
    expect(mockCandidate.missingFields).toEqual([
      'rooms',
      'toilet',
      'bathrooms',
      'carAccess',
      'motoAccess',
      'waterSupply',
      'electricitySupply',
    ]);
  });

  it('tracks carAccess, motoAccess, waterSupply, electricitySupply, and furnishedProperty in missingFields', async () => {
    const formattedDesc = [
      '  Villa T4 avec jardin',
      '  ✔️ Living lumineux',
      '',
      '✔️ 3 Chambres à l’étage',
    ].join('\n');

    const mockCandidate: any = {
      _id: 'cand-access-1',
      status: 'pending',
      matchedCityId: 'city-1',
      gcsImages: [],
      rawContent: 'Villa T4 avec jardin\n3 Chambres',
      extracted: {
        title: 'Villa T4',
        description: 'Villa T4 avec jardin',
        type: 'rent',
        houseType: 'villa',
        rent: 1500000,
        rooms: 3,
        toilet: 2,
        bathrooms: 2,
        area: 180,
        phone1: '0341234567',
        features: {
          carAccess: false,
          motoAccess: false,
          waterPumpSupplyJirama: true,
          electricityJirama: true,
          electricityPower: true,
        },
      },
      featureVerification: {
        carAccess: 'unknown',
        motoAccess: 'unknown',
        waterSupply: 'unknown',
        electricitySupply: 'unknown',
        furnishedProperty: 'unknown',
      },
      missingFields: [
        'carAccess',
        'motoAccess',
        'waterSupply',
        'electricitySupply',
        'furnishedProperty',
      ],
      save: jest.fn().mockResolvedValue(true),
    };

    const { service, candidateModel } = createHarness();
    candidateModel.findById = jest.fn().mockResolvedValue(mockCandidate);

    // Admin confirms carAccess='no', motoAccess='yes', Maka rano (replacing unconfirmed JIRAMA), no electricity, furnished
    await service.updateCandidate('cand-access-1', {
      description: `\n${formattedDesc}\n`,
      featureVerification: {
        carAccess: 'no',
        motoAccess: 'yes',
        electricitySupply: 'no',
        furnishedProperty: 'yes',
      },
      features: {
        waterPumpSupplyJirama: false,
        waterFetchExternal: true,
      },
    });

    expect(mockCandidate.extracted.description).toBe(formattedDesc);
    expect(mockCandidate.extracted.features.carAccess).toBe(false);
    expect(mockCandidate.extracted.features.motoAccess).toBe(true);
    expect(mockCandidate.extracted.features.waterPumpSupplyJirama).toBe(false);
    expect(mockCandidate.extracted.features.waterFetchExternal).toBe(true);
    expect(mockCandidate.extracted.features.electricityJirama).toBe(false);
    expect(mockCandidate.extracted.features.electricityPower).toBe(false);
    expect(mockCandidate.extracted.features.furnishedProperty).toBe(true);
    expect(mockCandidate.featureVerification).toEqual({
      carAccess: 'no',
      motoAccess: 'yes',
      waterSupply: 'yes',
      electricitySupply: 'no',
      furnishedProperty: 'yes',
    });
    expect(mockCandidate.missingFields).toEqual([]);

    // Confirming carAccess='yes' automatically implies motoAccess='yes'
    await service.updateCandidate('cand-access-1', {
      featureVerification: { carAccess: 'yes' },
    });
    expect(mockCandidate.extracted.features.carAccess).toBe(true);
    expect(mockCandidate.extracted.features.motoAccess).toBe(true);
    expect(mockCandidate.featureVerification).toEqual({
      carAccess: 'yes',
      motoAccess: 'yes',
      waterSupply: 'yes',
      electricitySupply: 'no',
      furnishedProperty: 'yes',
    });

    // Setting motoAccess='no' automatically implies carAccess='no'
    await service.updateCandidate('cand-access-1', {
      featureVerification: { motoAccess: 'no' },
    });
    expect(mockCandidate.extracted.features.carAccess).toBe(false);
    expect(mockCandidate.extracted.features.motoAccess).toBe(false);
    expect(mockCandidate.featureVerification).toEqual({
      carAccess: 'no',
      motoAccess: 'no',
      waterSupply: 'yes',
      electricitySupply: 'no',
      furnishedProperty: 'yes',
    });
    expect(mockCandidate.missingFields).toEqual([]);
  });

  it('deterministically re-analyzes pending candidates to restore layout and recover missed features', async () => {
    const rawMultiLine = [
      'Trano AMIDY Andoharanofotsy bord de route principal',
      '2 étages + terrasse',
      'terrasse farany ambony',
      'avec parking 2 voitures',
      'misy jiro sy rano',
    ].join('\n');

    const staleCandidate: any = {
      _id: 'cand-reanalyze-1',
      status: 'pending',
      matchedCityId: 'city-1',
      rawContent: rawMultiLine,
      extracted: {
        title: 'Trano AMIDY Andoharanofotsy',
        description:
          'Trano AMIDY Andoharanofotsy bord de route, 2 étages, électricité et eau.',
        type: 'sale',
        houseType: 'maison',
        price: 200000000,
        rooms: 5,
        toilet: 2,
        bathrooms: 2,
        area: 200,
        phone1: '0345464167',
        features: { electricityJirama: true, waterPumpSupplyJirama: true },
      },
      featureVerification: {},
      missingFields: [],
      save: jest.fn().mockResolvedValue(true),
    };

    const { service, candidateModel } = createHarness();
    candidateModel.find = jest.fn().mockResolvedValue([staleCandidate]);

    const res = await service.reanalyzePendingCandidates();
    expect(res).toEqual({ analyzed: 1, updated: 1 });
    expect(staleCandidate.save).toHaveBeenCalledTimes(1);
    expect(staleCandidate.extracted.description).toBe(rawMultiLine);
    expect(staleCandidate.extracted.features.roofTop).toBe(true);
    expect(staleCandidate.extracted.features.balcony).toBe(true);
    expect(staleCandidate.extracted.features.parkingSpaceAvailable).toBe(true);
    expect(staleCandidate.extracted.features.carAccess).toBe(true);
    expect(staleCandidate.extracted.features.motoAccess).toBe(true);
    expect(staleCandidate.extracted.livingRoom).toBe(1);
    expect(staleCandidate.extracted.kitchen).toBe(1);
    expect(staleCandidate.extracted.estimatedArea).toBe(200);
    expect(staleCandidate.featureVerification).toEqual({
      carAccess: 'yes',
      motoAccess: 'yes',
      waterSupply: 'yes',
      electricitySupply: 'yes',
      furnishedProperty: 'no',
    });
    expect(staleCandidate.missingFields).toEqual([]);
  });

  it('sets Property.created_at strictly to candidate.datePosted and uses resolvedCoords on approveCandidate', async () => {
    const validCityId = '507f1f77bcf86cd799439011';
    const validAdminId = '507f1f77bcf86cd799439099';
    const originalPostDate = new Date('2026-11-12T08:14:22.000Z');
    const candidateDoc: any = {
      _id: 'cand_100',
      status: 'pending',
      groupId: 'grp_1',
      groupName: 'Location Tana',
      canonicalPostId: 'post_100',
      postUrl: 'https://www.facebook.com/groups/grp_1/posts/post_100/',
      authorName: 'Rabe Jean',
      authorFbId: '1000999888777',
      authorUrl: 'https://www.facebook.com/profile.php?id=1000999888777',
      authorAvatarUrl: null,
      datePosted: originalPostDate,
      created_at: new Date('2026-11-12T08:20:00.000Z'),
      rawContent: 'Appartement F3 proche Lycée Français',
      gcsImages: ['https://storage.googleapis.com/tranogasy-img/a.jpg'],
      matchedCityId: validCityId,
      matchedCityLabel: 'Ambatobe — Antananarivo Renivohitra',
      cityCandidates: [
        { _id: validCityId, label: 'Ambatobe — Antananarivo Renivohitra', score: 99, distanceMeters: 95 },
      ],
      resolvedCoords: { lat: -18.86791, lng: 47.54723 },
      resolvedPlaceName: 'Lycée Français Ambatobe',
      resolvedAddress: 'Ambatobe, Antananarivo',
      resolutionSource: 'google_places_api',
      manualCityOverride: false,
      extracted: {
        title: 'Appartement F3 Ambatobe',
        description: 'Appartement F3 moderne proche Lycée Français',
        type: 'rent',
        houseType: 'apartment',
        price: null,
        rent: 1500000,
        rooms: 3,
        livingRoom: 1,
        kitchen: 1,
        toilet: 1,
        bathrooms: 1,
        area: 80,
        floor: '1er étage',
        phone1: '034 11 222 33',
        phone2: null,
        phone3: null,
        features: { carAccess: true },
        locationHints: ['Lycée Français Ambatobe'],
      },
      save: jest.fn().mockResolvedValue(true),
    };

    const propertiesService = {
      create: jest.fn().mockResolvedValue({ _id: 'prop_new_1' }),
    } as any;

    const cityModel = {
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: validCityId,
          fokontany: 'Ambatobe',
          commune: 'Antananarivo Renivohitra',
          district: 'Antananarivo II',
          region: 'Analamanga',
          coords: { lat: -18.8672, lng: 47.5469 },
        }),
      }),
    } as any;

    const candidateModel = {
      findById: jest.fn().mockResolvedValue(candidateDoc),
    } as any;

    const userModel = {
      findOne: jest.fn().mockResolvedValue({
        _id: 'shadow_user_1',
        username: 'Rabe Jean',
        avatar: null,
        save: jest.fn().mockResolvedValue(true),
      }),
    } as any;

    const groupModel = {
      updateOne: jest.fn().mockResolvedValue({ acknowledged: true }),
    } as any;

    const service = new FbIngestionService(
      { findOne: jest.fn() } as any,
      groupModel,
      { findOne: jest.fn().mockResolvedValue(null), create: jest.fn() } as any,
      candidateModel,
      { findById: jest.fn().mockResolvedValue(null) } as any,
      cityModel,
      userModel,
      propertiesService,
      {} as any,
      {} as any,
      {} as any,
      {
        isPermanentGcsUrl: jest.fn().mockReturnValue(true),
        reuploadFbAvatar: jest.fn().mockResolvedValue(null),
      } as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    await service.approveCandidate('cand_100', validAdminId);

    expect(propertiesService.create).toHaveBeenCalledTimes(1);
    const createdPayload = propertiesService.create.mock.calls[0][0];
    expect(createdPayload.created_at).toEqual(originalPostDate);
    expect(createdPayload.coords).toEqual({ lat: -18.86791, lng: 47.54723 });
  });

  it('uses cityDoc.coords on approveCandidate when manualCityOverride is true while still preserving created_at', async () => {
    const validCityId = '507f1f77bcf86cd799439011';
    const validAdminId = '507f1f77bcf86cd799439099';
    const originalPostDate = new Date('2026-11-11T16:40:00.000Z');
    const cityCentroid = { lat: -18.8672, lng: 47.5469 };

    const candidateDoc: any = {
      _id: 'cand_101',
      status: 'pending',
      groupId: 'grp_1',
      groupName: 'Location Tana',
      canonicalPostId: 'post_101',
      postUrl: 'https://www.facebook.com/groups/grp_1/posts/post_101/',
      authorName: 'Rabe Jean',
      authorFbId: '1000999888777',
      authorUrl: 'https://www.facebook.com/profile.php?id=1000999888777',
      authorAvatarUrl: null,
      datePosted: originalPostDate,
      rawContent: 'Villa T4 Ambatobe',
      gcsImages: ['https://storage.googleapis.com/tranogasy-img/a.jpg'],
      matchedCityId: validCityId,
      matchedCityLabel: 'Ambatobe — Antananarivo Renivohitra',
      cityCandidates: [],
      resolvedCoords: { lat: -18.901, lng: 47.512 },
      resolvedPlaceName: 'Old Hint',
      resolvedAddress: 'Antananarivo',
      resolutionSource: 'google_places_cache',
      manualCityOverride: true,
      extracted: {
        title: 'Villa T4 Ambatobe',
        description: 'Villa T4 Ambatobe calme',
        type: 'rent',
        houseType: 'villa',
        price: null,
        rent: 2500000,
        rooms: 4,
        livingRoom: 1,
        kitchen: 1,
        toilet: 2,
        bathrooms: 2,
        area: 150,
        floor: null,
        phone1: '034 11 222 33',
        phone2: null,
        phone3: null,
        features: {},
        locationHints: ['Ambatobe'],
      },
      save: jest.fn().mockResolvedValue(true),
    };

    const propertiesService = {
      create: jest.fn().mockResolvedValue({ _id: 'prop_new_2' }),
    } as any;

    const service = new FbIngestionService(
      { findOne: jest.fn() } as any,
      { updateOne: jest.fn().mockResolvedValue({ acknowledged: true }) } as any,
      { findOne: jest.fn().mockResolvedValue(null), create: jest.fn() } as any,
      { findById: jest.fn().mockResolvedValue(candidateDoc) } as any,
      { findById: jest.fn().mockResolvedValue(null) } as any,
      {
        findById: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue({
            _id: validCityId,
            fokontany: 'Ambatobe',
            commune: 'Antananarivo Renivohitra',
            district: 'Antananarivo II',
            region: 'Analamanga',
            coords: cityCentroid,
          }),
        }),
      } as any,
      {
        findOne: jest.fn().mockResolvedValue({
          _id: 'shadow_user_1',
          username: 'Rabe Jean',
          avatar: null,
          save: jest.fn().mockResolvedValue(true),
        }),
      } as any,
      propertiesService,
      {} as any,
      {} as any,
      {} as any,
      {
        isPermanentGcsUrl: jest.fn().mockReturnValue(true),
        reuploadFbAvatar: jest.fn().mockResolvedValue(null),
      } as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    await service.approveCandidate('cand_101', validAdminId);

    const createdPayload = propertiesService.create.mock.calls[0][0];
    expect(createdPayload.created_at).toEqual(originalPostDate);
    expect(createdPayload.coords).toEqual(cityCentroid);
  });

  it('repairs legacy approved FB Property.created_at during backfill with overwriteImmutable', async () => {
    const fbPostedAt = new Date('2026-10-20T14:05:00.000Z');
    const approvedMuchLater = new Date('2026-10-21T09:00:00.000Z');

    const { service, configModel, candidateModel, propertyModel } = createHarness();
    void configModel;

    candidateModel.find = jest.fn().mockReturnValue(
      createChainableQuery([
        {
          publishedPropertyId: 'prop_legacy_1',
          datePosted: fbPostedAt,
        },
      ]),
    );

    propertyModel.find.mockReturnValue(
      createChainableQuery([
        {
          _id: 'prop_legacy_1',
          title: 'Villa Ivandry',
          origin: 'facebook_scraper',
          owner: {
            _id: '507f1f77bcf86cd799439022',
            role: 'user',
            isShadowAccount: true,
          },
          sources: {
            postId: 'fb_post_legacy_1',
            postUrl: 'https://facebook.com/groups/1/posts/fb_post_legacy_1/',
          },
          created_at: approvedMuchLater,
        },
      ]),
    );

    const summary = await (service as any).executeBackfillJob();
    expect(summary.errorCount).toBe(0);
    expect(propertyModel.updateOne).toHaveBeenCalledWith(
      { _id: 'prop_legacy_1' },
      {
        $set: expect.objectContaining({
          created_at: fbPostedAt,
        }),
      },
      { overwriteImmutable: true },
    );
  });

  it('classifies candidates into auto_published, fast_check, and call_queue workflow lanes', () => {
    const { service } = createHarness();
    const baseCandidate = {
      matchedCityId: '65f000000000000000000001',
      resolutionSource: 'google_places_api',
      gcsImages: ['https://storage.googleapis.com/tranogasy-media/img1.jpg'],
      aiConfidence: 'high',
      extracted: {
        type: 'rent',
        houseType: 'house',
        rent: 500000,
        phone1: '034 11 222 33',
        qualityScore: 82,
      },
    };

    const autoExplicit = service.evaluateCandidateWorkflowLane(baseCandidate, {
      autoApproveEnabled: true,
      autoApproveMinQualityScore: 75,
      autoApproveAllowEstimatedPrice: true,
    });
    expect(autoExplicit.workflowLane).toBe('auto_published');
    expect(autoExplicit.eligibleForAutoApprove).toBe(true);

    const autoEstimated = service.evaluateCandidateWorkflowLane(
      {
        ...baseCandidate,
        extracted: {
          type: 'rent',
          houseType: 'house',
          rent: null,
          estimatedRent: 450000,
          phone1: '034 11 222 33',
          qualityScore: 80,
        },
      },
      {
        autoApproveEnabled: true,
        autoApproveMinQualityScore: 75,
        autoApproveAllowEstimatedPrice: true,
      },
    );
    expect(autoEstimated.workflowLane).toBe('auto_published');
    expect(autoEstimated.eligibleForAutoApprove).toBe(true);

    const fastCheckLowScore = service.evaluateCandidateWorkflowLane(
      {
        ...baseCandidate,
        extracted: { ...baseCandidate.extracted, qualityScore: 68 },
      },
      {
        autoApproveEnabled: true,
        autoApproveMinQualityScore: 75,
        autoApproveAllowEstimatedPrice: true,
      },
    );
    expect(fastCheckLowScore.workflowLane).toBe('fast_check');
    expect(fastCheckLowScore.eligibleForAutoApprove).toBe(false);

    const fastCheckDisabled = service.evaluateCandidateWorkflowLane(baseCandidate, {
      autoApproveEnabled: false,
      autoApproveMinQualityScore: 75,
      autoApproveAllowEstimatedPrice: true,
    });
    expect(fastCheckDisabled.workflowLane).toBe('fast_check');
    expect(fastCheckDisabled.eligibleForAutoApprove).toBe(false);

    const callQueueNoCity = service.evaluateCandidateWorkflowLane(
      {
        ...baseCandidate,
        matchedCityId: null,
      },
      {
        autoApproveEnabled: true,
        autoApproveMinQualityScore: 75,
        autoApproveAllowEstimatedPrice: true,
      },
    );
    expect(callQueueNoCity.workflowLane).toBe('call_queue');
    expect(callQueueNoCity.eligibleForAutoApprove).toBe(false);

    const callQueueNoPhone = service.evaluateCandidateWorkflowLane(
      {
        ...baseCandidate,
        extracted: { ...baseCandidate.extracted, phone1: null },
      },
      {
        autoApproveEnabled: true,
        autoApproveMinQualityScore: 75,
        autoApproveAllowEstimatedPrice: true,
      },
    );
    expect(callQueueNoPhone.workflowLane).toBe('call_queue');
    expect(callQueueNoPhone.eligibleForAutoApprove).toBe(false);
  });

  it('autoApprovePendingCandidates publishes eligible pending candidates and increments totalAutoApproved', async () => {
    const validCityId = '65f000000000000000000011';
    const eligibleCandidate: any = {
      _id: 'cand_auto_1',
      status: 'pending',
      groupId: 'grp_tana',
      groupName: 'Trano Ahofa Tana',
      canonicalPostId: 'post_auto_1',
      postUrl: 'https://facebook.com/groups/tana/posts/post_auto_1',
      authorName: 'Rabe Auto',
      authorUrl: 'https://facebook.com/rabe.auto',
      authorFbId: 'fb_auto_1',
      authorAvatarUrl: null,
      datePosted: new Date(Date.now() - 2 * 3600 * 1000),
      matchedCityId: validCityId,
      resolutionSource: 'google_places_api',
      resolvedCoords: { lat: -18.88, lng: 47.53 },
      cityCandidates: [{ cityId: validCityId, label: 'Ambatobe', score: 96 }],
      gcsImages: ['https://storage.googleapis.com/tranogasy-media/auto1.jpg'],
      aiConfidence: 'high',
      rawContent: 'Trano ahofa Ambatobe, 2 chambres, acces voiture, JIRAMA, 600 000 Ar',
      extracted: {
        title: 'Maison T3 Ambatobe',
        description: 'Trano ahofa Ambatobe',
        type: 'rent',
        houseType: 'house',
        rent: 600000,
        price: null,
        rooms: 2,
        livingRoom: 1,
        kitchen: 1,
        toilet: 1,
        bathrooms: 1,
        area: 75,
        phone1: '034 55 666 77',
        phone2: null,
        phone3: null,
        qualityScore: 86,
        features: { carAccess: true },
        locationHints: ['Ambatobe'],
      },
      save: jest.fn().mockResolvedValue(true),
    };

    const callQueueCandidate: any = {
      _id: 'cand_call_1',
      status: 'pending',
      groupId: 'grp_tana',
      groupName: 'Trano Ahofa Tana',
      canonicalPostId: 'post_call_1',
      postUrl: 'https://facebook.com/groups/tana/posts/post_call_1',
      matchedCityId: null,
      gcsImages: ['https://storage.googleapis.com/tranogasy-media/call1.jpg'],
      aiConfidence: 'medium',
      rawContent: 'Trano tsara ahofa',
      extracted: {
        title: 'Trano tsara',
        type: 'rent',
        houseType: 'house',
        rent: 300000,
        phone1: null,
        qualityScore: 50,
        features: {},
      },
      save: jest.fn().mockResolvedValue(true),
    };

    const configModel: any = {
      findOne: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          key: 'default',
          autoApproveEnabled: true,
          autoApproveMinQualityScore: 75,
          autoApproveAllowEstimatedPrice: true,
        }),
      }),
      updateOne: jest.fn().mockResolvedValue({ acknowledged: true }),
    };

    const candidateModel: any = {
      find: jest.fn().mockResolvedValue([eligibleCandidate, callQueueCandidate]),
      findById: jest.fn().mockImplementation(async (id: string) => {
        if (id === 'cand_auto_1') return eligibleCandidate;
        if (id === 'cand_call_1') return callQueueCandidate;
        return null;
      }),
    };

    const cityModel: any = {
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: validCityId,
          fokontany: 'Ambatobe',
          commune: 'Antananarivo Renivohitra',
          district: 'Antananarivo II',
          region: 'Analamanga',
          coords: { lat: -18.8672, lng: 47.5469 },
        }),
      }),
    };

    const userModel: any = {
      findOne: jest.fn().mockResolvedValue({
        _id: 'shadow_auto_1',
        username: 'Rabe Auto',
        avatar: null,
        save: jest.fn().mockResolvedValue(true),
      }),
    };

    const groupModel: any = {
      updateOne: jest.fn().mockResolvedValue({ acknowledged: true }),
    };

    const propertiesService: any = {
      create: jest.fn().mockResolvedValue({ _id: 'prop_auto_1' }),
    };

    const service = new FbIngestionService(
      configModel,
      groupModel,
      { findOne: jest.fn().mockResolvedValue(null), create: jest.fn() } as any,
      candidateModel,
      { findById: jest.fn().mockResolvedValue(null) } as any,
      cityModel,
      userModel,
      propertiesService,
      {} as any,
      {} as any,
      {} as any,
      {
        isPermanentGcsUrl: jest.fn().mockReturnValue(true),
        reuploadFbAvatar: jest.fn().mockResolvedValue(null),
      } as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    const res = await service.autoApprovePendingCandidates();

    expect(res).toEqual({ scanned: 2, autoApproved: 1 });
    expect(propertiesService.create).toHaveBeenCalledTimes(1);
    expect(eligibleCandidate.status).toBe('approved');
    expect(eligibleCandidate.autoApproved).toBe(true);
    expect(eligibleCandidate.workflowLane).toBe('auto_published');
    expect(eligibleCandidate.publishedPropertyId).toBe('prop_auto_1');
    expect(callQueueCandidate.status).toBe('pending');
    expect(callQueueCandidate.workflowLane).toBe('call_queue');
    expect(configModel.updateOne).toHaveBeenCalledWith(
      { key: 'default' },
      { $inc: { totalAutoApproved: 1 } },
    );
  });

  it('unpublishCandidate deletes published property, decrements group approvedCount, and returns candidate to pending', async () => {
    const { service, candidateModel, propertyModel } = createHarness();
    const approvedDoc: any = {
      _id: 'cand_unpub_1',
      status: 'approved',
      groupId: 'grp_tana',
      publishedPropertyId: 'prop_pub_99',
      autoApproved: true,
      autoApproveReason: 'Auto-validé (Confiance haute + Prix affiché)',
      workflowLane: 'auto_published',
      matchedCityId: '65f000000000000000000022',
      gcsImages: ['https://storage.googleapis.com/tranogasy-media/p1.jpg'],
      extracted: {
        type: 'rent',
        houseType: 'house',
        rent: 400000,
        phone1: '034 22 333 44',
      },
      reviewedAt: new Date('2026-11-15T10:00:00Z'),
      save: jest.fn().mockResolvedValue(true),
    };

    candidateModel.findById = jest.fn().mockResolvedValue(approvedDoc);
    propertyModel.findByIdAndDelete = jest.fn().mockResolvedValue({ _id: 'prop_pub_99' });
    const groupModel = (service as any).groupModel;
    groupModel.updateOne = jest.fn().mockResolvedValue({ acknowledged: true });

    const res = await service.unpublishCandidate('cand_unpub_1');

    expect(propertyModel.findByIdAndDelete).toHaveBeenCalledWith('prop_pub_99');
    expect(groupModel.updateOne).toHaveBeenCalledWith(
      { groupId: 'grp_tana', approvedCount: { $gt: 0 } },
      { $inc: { approvedCount: -1 } },
    );
    expect(approvedDoc.status).toBe('pending');
    expect(approvedDoc.publishedPropertyId).toBeNull();
    expect(approvedDoc.autoApproved).toBe(false);
    expect(approvedDoc.autoApproveReason).toBeNull();
    expect(approvedDoc.reviewedAt).toBeNull();
    expect(approvedDoc.save).toHaveBeenCalledTimes(1);
    expect(res.candidate).toBe(approvedDoc);
  });

  it('prevents a second backend instance from interrupting an active lease and respects stale expiry', async () => {
    let sharedConfig: Record<string, any> = {
      key: 'default',
      isLive: true,
      pollIntervalMinutes: 30,
      onlyActiveHours: false,
      activeHourStart: 6,
      activeHourEnd: 22,
      geminiModel: 'gemini-3.5-flash-lite',
      lastPollStatus: 'idle',
      lastPollPhase: 'idle',
      lastPollMessage: null,
      lastPollStartedAt: new Date(Date.now() - 45 * 60_000),
      lastRunProgress: null,
      lastError: null,
      activeRun: null,
      activeBackfill: null,
      backfillJob: null,
    };

    const setNestedPath = (obj: Record<string, any>, pathKey: string, val: any) => {
      const parts = pathKey.split('.');
      let cur = obj;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') {
          cur[parts[i]] = {};
        }
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = val;
    };

    const applyUpdate = (update: any) => {
      if (update?.$set) {
        for (const [k, v] of Object.entries(update.$set)) {
          if (k.includes('.')) {
            setNestedPath(sharedConfig, k, v);
          } else {
            sharedConfig[k] = v;
          }
        }
      }
      if (update?.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          sharedConfig[k] = (Number(sharedConfig[k]) || 0) + Number(v);
        }
      }
    };

    const sharedConfigModel: any = {
      findOne: jest.fn(() => {
        const snapshot = {
          ...sharedConfig,
          activeRun: sharedConfig.activeRun ? { ...sharedConfig.activeRun } : null,
        };
        return {
          lean: jest.fn().mockImplementation(async () => ({ ...snapshot })),
          ...snapshot,
          then: (resolve: (val: any) => void) => resolve({ ...snapshot }),
        };
      }),
      updateOne: jest.fn(async (_filter: any, update: any) => {
        applyUpdate(update);
        return { modifiedCount: 1 };
      }),
      findOneAndUpdate: jest.fn(async (_filter: any, update: any) => {
        const activeRun = sharedConfig.activeRun;
        const staleMs = 120_000;
        const activeHeartbeatFresh =
          activeRun &&
          activeRun.heartbeatAt &&
          Date.now() - new Date(activeRun.heartbeatAt).getTime() < staleMs;
        if (activeHeartbeatFresh) {
          return null;
        }
        applyUpdate(update);
        return { ...sharedConfig };
      }),
    };

    let releaseDownload!: () => void;
    const brightDataA: any = {
      downloadSnapshot: jest.fn(
        () =>
          new Promise<any[]>((resolve) => {
            releaseDownload = () => resolve([]);
          }),
      ),
    };
    const brightDataB: any = {
      triggerCollection: jest.fn(),
      downloadSnapshot: jest.fn().mockResolvedValue([]),
    };

    const makeService = (brightData: any) =>
      new FbIngestionService(
        sharedConfigModel,
        {
          countDocuments: jest.fn().mockResolvedValue(1),
          find: jest.fn(() => createChainableQuery([])),
        } as any,
        { findOne: jest.fn().mockResolvedValue(null), create: jest.fn() } as any,
        { find: jest.fn(() => createChainableQuery([])) } as any,
        { find: jest.fn(() => createChainableQuery([])) } as any,
        { findById: jest.fn() } as any,
        { findOne: jest.fn().mockResolvedValue({ role: 'admin' }) } as any,
        { create: jest.fn() } as any,
        brightData,
        {} as any,
        {} as any,
        {
          isPermanentGcsUrl: jest.fn().mockReturnValue(true),
          reuploadFbAvatar: jest.fn().mockResolvedValue(null),
        } as any,
        { get: jest.fn().mockReturnValue(undefined) } as any,
      );

    const instanceA = makeService(brightDataA);
    const instanceB = makeService(brightDataB);

    const startRes = await instanceA.startImportInBackground('sd_shared_1');
    expect(startRes.started).toBe(true);
    // Underlying root status stays non-running so legacy servers never mark it interrupted
    expect(sharedConfig.lastPollStatus).toBe('idle');
    expect(sharedConfig.activeRun?.status).toBe('importing_snapshot');

    // Instance B polling config sees projected running state and MUST NOT kill Instance A's run
    const cfgFromB = await instanceB.getConfig();
    expect(cfgFromB.lastPollStatus).toBe('importing_snapshot');
    expect(sharedConfig.activeRun?.status).toBe('importing_snapshot');

    // Instance B schedulerTick and concurrent import must skip/reject while lease is active
    await (instanceB as any).schedulerTick();
    expect(brightDataB.triggerCollection).not.toHaveBeenCalled();
    await expect(instanceB.startImportInBackground('sd_other')).rejects.toThrow(
      'An ingestion run is already in progress',
    );

    // Finish Instance A's download and let background import settle cleanly
    releaseDownload();
    await new Promise((r) => setTimeout(r, 30));
    const afterFinish = await instanceB.getConfig();
    expect(afterFinish.lastPollStatus).toBe('idle');
    expect(afterFinish.lastPollPhase).toBe('completed');
    expect(sharedConfig.activeRun).toBeNull();

    // Now simulate a truly dead remote host lease (> 2 min stale heartbeat)
    sharedConfig.activeRun = {
      ownerId: 'remote-crashed-host:999:uuid',
      ownerHost: 'remote-crashed-host',
      ownerPid: 999,
      heartbeatAt: new Date(Date.now() - 180_000),
      status: 'running',
      phase: 'waiting_brightdata',
      message: 'Stale run',
      snapshotId: 'sd_stale',
      startedAt: new Date(Date.now() - 200_000),
      progress: { current: 20, total: 100, percent: 21, unit: 'percent' },
    };
    const recovered = await instanceB.getConfig();
    expect(recovered.lastPollStatus).toBe('error');
    expect(recovered.lastPollPhase).toBe('interrupted');
    expect(sharedConfig.activeRun).toBeNull();
  });

  it('does not prematurely interrupt a legacy running state whose updated_at is fresh', async () => {
    const { service, getStoredConfig } = createHarness({
      lastPollStatus: 'running',
      lastPollPhase: 'waiting_brightdata',
      updated_at: new Date(),
    });

    const cfg = await service.getConfig();
    expect(cfg.lastPollStatus).toBe('running');
    expect(getStoredConfig().lastPollStatus).toBe('running');
  });

  it('continues processing remaining snapshot posts when seenModel hits duplicate key or post prep fails', async () => {
    const { service, configModel } = createHarness();
    const seenModel = (service as any).seenModel;
    let createCalls = 0;
    seenModel.create = jest.fn().mockImplementation(async () => {
      createCalls++;
      if (createCalls === 1) {
        const dupErr: any = new Error('E11000 duplicate key');
        dupErr.code = 11000;
        throw dupErr;
      }
      return {};
    });
    seenModel.deleteOne = jest.fn().mockResolvedValue({ deletedCount: 1 });
    seenModel.find = jest.fn(() => {
      const q: any = {
        sort: jest.fn(() => q),
        limit: jest.fn(() => q),
        lean: jest.fn().mockResolvedValue([]),
        then: (resolve: (val: any) => void, reject?: (err: any) => void) =>
          Promise.resolve([]).then(resolve, reject),
      };
      return q;
    });

    (service as any).propertyModel.findOne = jest.fn(() => createChainableQuery(null));
    (service as any).propertyModel.find = jest.fn(() => createChainableQuery([]));
    (service as any).geminiService = {
      parsePost: jest
        .fn()
        .mockResolvedValueOnce({
          modelUsed: 'gemini-3.5-flash-lite',
          parsed: {
            category: 'house_or_apartment',
            type: 'rent',
            houseType: 'maison',
            title: 'Maison test 1',
            description: 'Maison test 1',
            priceAriary: null,
            rentAriary: 400000,
            estimatedPriceAriary: null,
            estimatedRentAriary: 400000,
            estimatedPriceMin: 350000,
            estimatedPriceMax: 450000,
            estimatedPriceConfidence: 'medium',
            rooms: 2,
            livingRoom: 1,
            kitchen: 1,
            toilet: 1,
            bathrooms: 1,
            area: null,
            estimatedArea: 60,
            visualCondition: 'good',
            qualityScore: 80,
            recommendedCoverIndex: 0,
            imageContactRedactions: [],
            visitFee: null,
            cautionPercent: null,
            cautionAmount: null,
            commissionPercent: null,
            commissionAmount: null,
            floor: null,
            locationHints: ['Ivandry'],
            phones: ['0341234567'],
            features: {},
            featureVerification: {},
            aiConfidence: 'high',
            aiNotes: '',
          },
        })
        .mockResolvedValueOnce({
          modelUsed: 'gemini-3.5-flash-lite',
          parsed: {
            category: 'spam_or_other',
            type: null,
            houseType: null,
            title: 'Spam',
            description: 'Spam',
            priceAriary: null,
            rentAriary: null,
            estimatedPriceAriary: null,
            estimatedRentAriary: null,
            estimatedPriceMin: null,
            estimatedPriceMax: null,
            estimatedPriceConfidence: 'low',
            rooms: null,
            livingRoom: null,
            kitchen: null,
            toilet: null,
            bathrooms: null,
            area: null,
            estimatedArea: null,
            visualCondition: 'average',
            qualityScore: 10,
            recommendedCoverIndex: null,
            imageContactRedactions: [],
            visitFee: null,
            cautionPercent: null,
            cautionAmount: null,
            commissionPercent: null,
            commissionAmount: null,
            floor: null,
            locationHints: [],
            phones: [],
            features: {},
            featureVerification: {},
            aiConfidence: 'low',
            aiNotes: '',
          },
        }),
    };
    (service as any).cityMatcherService = {
      matchLocation: jest.fn().mockRejectedValueOnce(new Error('Transient city failure')),
    };

    const summary = await service.processSnapshotRecords(
      'sd_resilient',
      [
        {
          post_id: 'p_dup',
          group_id: 'g1',
          group_name: 'Groupe 1',
          url: 'https://www.facebook.com/groups/g1/posts/p_dup/',
          content: 'Maison a louer Ivandry 0341111111',
          attachments: [{ type: 'Photo', url: 'https://fb.example/1.jpg' }],
        },
        {
          post_id: 'p_prep_err',
          group_id: 'g1',
          group_name: 'Groupe 1',
          url: 'https://www.facebook.com/groups/g1/posts/p_prep_err/',
          content: 'Maison a louer Ivandry 0342222222',
          attachments: [{ type: 'Photo', url: 'https://fb.example/2.jpg' }],
        },
        {
          post_id: 'p_ok_spam',
          group_id: 'g1',
          group_name: 'Groupe 1',
          url: 'https://www.facebook.com/groups/g1/posts/p_ok_spam/',
          content: 'Vente camera wifi 0343333333',
          attachments: [{ type: 'Photo', url: 'https://fb.example/3.jpg' }],
        },
      ],
      true,
    );

    expect(summary.duplicateSkipped).toBe(1);
    expect(summary.spamSkipped).toBe(1);
    expect(summary.errors).toHaveLength(1);
    expect(summary.errors[0]).toContain('Transient city failure');
    expect(seenModel.deleteOne).toHaveBeenCalledWith({ canonicalPostId: 'p_prep_err' });
    const progressUpdates = configModel.updateOne.mock.calls
      .map(([, u]: any[]) => u?.$set?.lastRunProgress)
      .filter(Boolean);
    expect(progressUpdates[progressUpdates.length - 1]?.percent).toBe(100);
  });

  it('computes live schedulerDiagnostics, countdowns, night sleep, and records activityLog & runHistory', async () => {
    let storedConfig: Record<string, any> = {
      key: 'default',
      isLive: false,
      pollIntervalMinutes: 15,
      onlyActiveHours: false,
      activeHourStart: 6,
      activeHourEnd: 22,
      geminiModel: 'gemini-3.5-flash-lite',
      lastPollStatus: 'idle',
      lastPollPhase: 'idle',
      lastPollMessage: null,
      lastPollStartedAt: new Date(Date.now() - 5 * 60_000),
      lastRunProgress: null,
      lastError: null,
      activeRun: null,
      activeBackfill: null,
      backfillJob: null,
      activityLog: [],
      runHistory: [],
    };

    const applyUpdate = (update: any) => {
      if (update?.$set) {
        storedConfig = { ...storedConfig, ...update.$set };
      }
      if (update?.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          storedConfig[k] = (Number(storedConfig[k]) || 0) + Number(v);
        }
      }
      if (update?.$push) {
        for (const [k, spec] of Object.entries<any>(update.$push)) {
          const existing = Array.isArray(storedConfig[k]) ? storedConfig[k] : [];
          const items = Array.isArray(spec?.$each) ? spec.$each : [spec];
          const combined = [...existing, ...items];
          const slice = typeof spec?.$slice === 'number' ? spec.$slice : 0;
          storedConfig[k] = slice < 0 ? combined.slice(slice) : combined;
        }
      }
    };

    const configModel: any = {
      findOne: jest.fn(() => ({
        lean: jest.fn().mockImplementation(async () => ({ ...storedConfig })),
        ...storedConfig,
        then: (resolve: (val: any) => void) => resolve({ ...storedConfig }),
      })),
      updateOne: jest.fn(async (_filter: any, update: any) => {
        applyUpdate(update);
        return { modifiedCount: 1 };
      }),
      findOneAndUpdate: jest.fn(async (_filter: any, update: any) => {
        applyUpdate(update);
        return { ...storedConfig };
      }),
    };

    let activeCount = 3;
    const groupModel: any = {
      countDocuments: jest.fn(async (filter?: any) =>
        filter && filter.isActive === true ? activeCount : 5,
      ),
    };

    const service = new FbIngestionService(
      configModel,
      groupModel,
      { findOne: jest.fn().mockResolvedValue(null), create: jest.fn() } as any,
      { find: jest.fn(() => createChainableQuery([])) } as any,
      { find: jest.fn(() => createChainableQuery([])) } as any,
      { findById: jest.fn() } as any,
      { findOne: jest.fn().mockResolvedValue({ role: 'admin' }) } as any,
      { create: jest.fn() } as any,
      { downloadSnapshot: jest.fn().mockResolvedValue([]) } as any,
      {} as any,
      {} as any,
      {
        isPermanentGcsUrl: jest.fn().mockReturnValue(true),
        reuploadFbAvatar: jest.fn().mockResolvedValue(null),
      } as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    // 1. Paused state
    const pausedDiag = await service.getConfigWithDiagnostics();
    expect(pausedDiag.schedulerDiagnostics.state).toBe('paused');
    expect(pausedDiag.schedulerDiagnostics.nextScheduledRunAt).toBeNull();
    expect(pausedDiag.schedulerDiagnostics.activeGroupsCount).toBe(3);

    // 2. Enabling LIVE logs scheduler_started and calculates ~10 min remaining on 15-min cycle
    const liveDiag = await service.updateConfig({ isLive: true });
    expect(liveDiag.schedulerDiagnostics.state).toBe('waiting_next_cycle');
    expect(liveDiag.schedulerDiagnostics.cycleDurationSeconds).toBe(900);
    expect(liveDiag.schedulerDiagnostics.secondsUntilNextRun).toBeGreaterThan(500);
    expect(liveDiag.schedulerDiagnostics.secondsUntilNextRun).toBeLessThanOrEqual(605);
    expect(liveDiag.activityLog[0]?.kind).toBe('scheduler_started');

    // 3. No active groups overrides waiting state
    activeCount = 0;
    const noGroupDiag = await service.getConfigWithDiagnostics();
    expect(noGroupDiag.schedulerDiagnostics.state).toBe('no_active_groups');

    // 4. Night sleep computation in UTC+3 (23:00 Tana -> wakes at 06:00 Tana = 7h)
    activeCount = 3;
    const nightNowMs = Date.UTC(2026, 10, 16, 20, 0, 0); // 23:00 UTC+3
    const nightDiag = (service as any).computeSchedulerDiagnostics(
      { ...storedConfig, onlyActiveHours: true, activeHourStart: 6, activeHourEnd: 22 },
      3,
      5,
      nightNowMs,
    );
    expect(nightDiag.state).toBe('sleeping_night');
    expect(nightDiag.isWithinActiveHours).toBe(false);
    expect(nightDiag.secondsUntilNextRun).toBe(7 * 3600);

    // 5. Importing a snapshot records run_started, run_completed, and runHistory entry
    await service.importSnapshot('sd_diag_test');
    const afterImport = await service.getConfigWithDiagnostics();
    expect(afterImport.runHistory).toHaveLength(1);
    expect(afterImport.runHistory[0]?.snapshotId).toBe('sd_diag_test');
    expect(afterImport.runHistory[0]?.trigger).toBe('snapshot');
    expect(afterImport.runHistory[0]?.status).toBe('completed');
    expect(afterImport.activityLog.some((e: any) => e.kind === 'run_completed')).toBe(true);

    // 6. Pausing records scheduler_paused
    const afterPause = await service.updateConfig({ isLive: false });
    expect(afterPause.schedulerDiagnostics.state).toBe('paused');
    expect(afterPause.activityLog[0]?.kind).toBe('scheduler_paused');
  });

  it('chunks >7 groups into smaller Bright Data batches, saves timed-out snapshots, and auto-recovers without double-triggering', async () => {
    let storedConfig: Record<string, any> = {
      key: 'default',
      isLive: true,
      pollIntervalMinutes: 15,
      onlyActiveHours: false,
      activeHourStart: 6,
      activeHourEnd: 22,
      geminiModel: 'gemini-3.5-flash-lite',
      lastPollStatus: 'idle',
      lastPollPhase: 'idle',
      lastPollMessage: null,
      lastPollStartedAt: new Date(Date.now() - 20 * 60_000),
      lastRunProgress: null,
      lastError: null,
      activeRun: null,
      activeBackfill: null,
      backfillJob: null,
      activityLog: [],
      runHistory: [],
      pendingSnapshots: [],
    };

    const applyUpdate = (update: any) => {
      if (update?.$set) {
        storedConfig = { ...storedConfig, ...update.$set };
      }
      if (update?.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          storedConfig[k] = (Number(storedConfig[k]) || 0) + Number(v);
        }
      }
      if (update?.$push) {
        for (const [k, spec] of Object.entries<any>(update.$push)) {
          const existing = Array.isArray(storedConfig[k]) ? storedConfig[k] : [];
          const items = Array.isArray(spec?.$each) ? spec.$each : [spec];
          const combined = [...existing, ...items];
          const slice = typeof spec?.$slice === 'number' ? spec.$slice : 0;
          storedConfig[k] = slice < 0 ? combined.slice(slice) : combined;
        }
      }
    };

    const configModel: any = {
      findOne: jest.fn(() => ({
        lean: jest.fn().mockImplementation(async () => ({ ...storedConfig })),
        ...storedConfig,
        then: (resolve: (val: any) => void) => resolve({ ...storedConfig }),
      })),
      updateOne: jest.fn(async (_filter: any, update: any) => {
        applyUpdate(update);
        return { modifiedCount: 1 };
      }),
      findOneAndUpdate: jest.fn(async (_filter: any, update: any) => {
        applyUpdate(update);
        return { ...storedConfig };
      }),
    };

    const targets = Array.from({ length: 10 }, (_, idx) => ({
      groupId: `g_${idx + 1}`,
      name: `Groupe ${idx + 1}`,
      url: `https://www.facebook.com/groups/g_${idx + 1}/`,
      isActive: true,
      scrapeLimitPer30Min: 5,
      recentPostIds: [],
    }));

    const groupModel: any = {
      countDocuments: jest.fn().mockResolvedValue(10),
      find: jest.fn(() => createChainableQuery(targets)),
    };

    const brightDataService: any = {
      triggerCollection: jest
        .fn()
        .mockResolvedValueOnce('sd_batch_1')
        .mockResolvedValueOnce('sd_batch_2'),
      waitForSnapshot: jest
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(
          new BrightDataSnapshotTimeoutError('sd_batch_2', 600, 'running', 4),
        ),
      downloadSnapshot: jest.fn().mockResolvedValue([]),
      getSnapshotProgress: jest
        .fn()
        .mockResolvedValueOnce({ status: 'running', records: 6 })
        .mockResolvedValueOnce({ status: 'ready', records: 9 }),
    };

    const service = new FbIngestionService(
      configModel,
      groupModel,
      { findOne: jest.fn().mockResolvedValue(null), create: jest.fn() } as any,
      { find: jest.fn(() => createChainableQuery([])) } as any,
      { find: jest.fn(() => createChainableQuery([])) } as any,
      { findById: jest.fn() } as any,
      { findOne: jest.fn().mockResolvedValue({ role: 'admin' }) } as any,
      { create: jest.fn() } as any,
      brightDataService,
      {} as any,
      {} as any,
      {
        isPermanentGcsUrl: jest.fn().mockReturnValue(true),
        reuploadFbAvatar: jest.fn().mockResolvedValue(null),
      } as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    // 1. Run 10 active groups -> splits into batch 1 (7 groups) and batch 2 (3 groups)
    const runRes = await service.runActiveGroups();
    expect(brightDataService.triggerCollection).toHaveBeenCalledTimes(2);
    expect(brightDataService.triggerCollection.mock.calls[0][0]).toHaveLength(7);
    expect(brightDataService.triggerCollection.mock.calls[1][0]).toHaveLength(3);
    expect(runRes.errors).toHaveLength(1);
    expect(storedConfig.pendingSnapshots).toHaveLength(1);
    expect(storedConfig.pendingSnapshots[0]?.snapshotId).toBe('sd_batch_2');

    // 2. While pending snapshot is still running upstream, schedulerTick must NOT trigger a new paid job
    (service as any).lastPendingCheckMs = 0;
    await (service as any).schedulerTick();
    expect(brightDataService.getSnapshotProgress).toHaveBeenCalledWith('sd_batch_2');
    expect(brightDataService.triggerCollection).toHaveBeenCalledTimes(2);
    expect(storedConfig.pendingSnapshots[0]?.lastRecords).toBe(6);

    // 3. Once Bright Data reports ready, schedulerTick auto-recovers sd_batch_2 for free & clears pendingSnapshots
    (service as any).lastPendingCheckMs = 0;
    await (service as any).schedulerTick();
    expect(brightDataService.downloadSnapshot).toHaveBeenCalledWith('sd_batch_2', expect.anything());
    expect(storedConfig.pendingSnapshots).toHaveLength(0);
    expect(brightDataService.triggerCollection).toHaveBeenCalledTimes(2);
  });

  it('ignores benign Bright Data "Posts not found" records instead of flagging the run as an error', async () => {
    const { service, getStoredConfig } = createHarness({ lastError: 'Old error' });
    const groupUpdateOne = jest.fn().mockResolvedValue({ modifiedCount: 1 });
    (service as any).groupModel.updateOne = groupUpdateOne;

    const summary = await service.processSnapshotRecords(
      'sd_empty_notice',
      [
        {
          error: 'Posts not found',
          input: { url: 'https://www.facebook.com/groups/1728248407406286/' },
        },
        {
          error: 'Posts for the specified period were not found',
          input: { url: 'https://www.facebook.com/groups/3582828038536014/' },
        },
        {
          post_id: 'p_vid',
          group_id: 'g_active',
          group_name: 'Groupe Actif',
          url: 'https://www.facebook.com/groups/g_active/posts/p_vid/',
          content: 'Video only post',
          attachments: [{ type: 'Video', url: 'https://fb.example/v.mp4' }],
        },
      ],
      false,
    );

    expect(summary.errors).toEqual([]);
    expect(summary.totalRawRecords).toBe(1);
    expect(summary.videoOnlySkipped).toBe(1);
    expect(groupUpdateOne).toHaveBeenCalledWith(
      { groupId: '1728248407406286' },
      expect.objectContaining({
        $set: expect.objectContaining({ lastRunFetchedCount: 0, lastRunCapturedAll: true }),
      }),
    );
    expect(groupUpdateOne).toHaveBeenCalledWith(
      { groupId: '3582828038536014' },
      expect.objectContaining({
        $set: expect.objectContaining({ lastRunFetchedCount: 0, lastRunCapturedAll: true }),
      }),
    );

    await (service as any).finalizeRunSuccess(summary);
    expect(getStoredConfig().lastPollStatus).toBe('idle');
    expect(getStoredConfig().lastPollPhase).toBe('completed');
    expect(getStoredConfig().lastError).toBeNull();
  });

  it('computes Bright Data start_date in MM-DD-YYYY Tana time with yesterday fallback before 08:00', () => {
    const { service } = createHarness();
    // 2026-12-19 06:30 Tana (03:30 UTC) -> before 08:00 -> yesterday 12-18-2026
    const earlyMorningUtc = Date.UTC(2026, 11, 19, 3, 30, 0);
    expect(service.computeBrightDataStartDate(earlyMorningUtc)).toBe('12-18-2026');

    // 2026-12-19 10:00 Tana (07:00 UTC) -> >= 08:00 -> today 12-19-2026
    const daytimeUtc = Date.UTC(2026, 11, 19, 7, 0, 0);
    expect(service.computeBrightDataStartDate(daytimeUtc)).toBe('12-19-2026');
  });

  it('rotates scheduled 30-min cycles across due groups and prioritizes overdue high-yield groups', () => {
    const { service } = createHarness({ pollIntervalMinutes: 30 });
    const now = Date.UTC(2026, 11, 19, 9, 0, 0);
    const minsAgo = (m: number) => new Date(now - m * 60_000);

    const groups = [
      { groupId: 'g1', scrapeLimitPer30Min: 5, uniqueAccepted: 200, duplicateSkipped: 100, lastRunAt: minsAgo(65) }, // due (60m)
      { groupId: 'g2', scrapeLimitPer30Min: 5, uniqueAccepted: 180, duplicateSkipped: 110, lastRunAt: minsAgo(30) }, // not due yet (60m)
      { groupId: 'g3', scrapeLimitPer30Min: 4, uniqueAccepted: 100, duplicateSkipped: 90, lastRunAt: minsAgo(95) },  // due (90m)
      { groupId: 'g4', scrapeLimitPer30Min: 4, uniqueAccepted: 60, duplicateSkipped: 250, lastRunAt: minsAgo(90) },  // redundant -> 120m cooldown, not due
      { groupId: 'g5', scrapeLimitPer30Min: 3, uniqueAccepted: 40, duplicateSkipped: 30, lastRunAt: null },          // never run -> due first
      { groupId: 'g6', scrapeLimitPer30Min: 5, uniqueAccepted: 190, duplicateSkipped: 100, lastRunAt: minsAgo(70) }, // due (60m)
      { groupId: 'g7', scrapeLimitPer30Min: 5, uniqueAccepted: 170, duplicateSkipped: 100, lastRunAt: minsAgo(62) }, // due (60m)
      { groupId: 'g8', scrapeLimitPer30Min: 3, uniqueAccepted: 50, duplicateSkipped: 40, lastRunAt: minsAgo(130) },  // due (120m)
      { groupId: 'g9', scrapeLimitPer30Min: 4, uniqueAccepted: 90, duplicateSkipped: 80, lastRunAt: minsAgo(40) },   // not due (90m)
    ];

    const selected = service.selectTargetsForScheduledCycle(groups, { pollIntervalMinutes: 30 }, now);
    // Always runs at least 5 groups per 30-min cycle when >= 5 groups are active
    expect(selected).toHaveLength(5);
    expect(selected[0].groupId).toBe('g5'); // never run goes first
    const ids = selected.map((g) => g.groupId);
    expect(ids).not.toContain('g2');
    expect(ids).not.toContain('g4');
    expect(ids).not.toContain('g9');

    // When only 1 group is strictly due out of 7, still top up to 5 groups per 30-min cycle
    const mostlyFresh = [
      { groupId: 'g1', scrapeLimitPer30Min: 5, uniqueAccepted: 200, duplicateSkipped: 100, lastRunAt: minsAgo(70) }, // only due one
      { groupId: 'g2', scrapeLimitPer30Min: 5, uniqueAccepted: 180, duplicateSkipped: 110, lastRunAt: minsAgo(45) },
      { groupId: 'g3', scrapeLimitPer30Min: 5, uniqueAccepted: 170, duplicateSkipped: 100, lastRunAt: minsAgo(40) },
      { groupId: 'g4', scrapeLimitPer30Min: 4, uniqueAccepted: 100, duplicateSkipped: 80, lastRunAt: minsAgo(35) },
      { groupId: 'g5', scrapeLimitPer30Min: 4, uniqueAccepted: 90, duplicateSkipped: 70, lastRunAt: minsAgo(30) },
      { groupId: 'g6', scrapeLimitPer30Min: 4, uniqueAccepted: 80, duplicateSkipped: 60, lastRunAt: minsAgo(15) },
      { groupId: 'g7', scrapeLimitPer30Min: 3, uniqueAccepted: 50, duplicateSkipped: 40, lastRunAt: minsAgo(10) },
    ];
    const toppedUp = service.selectTargetsForScheduledCycle(mostlyFresh, { pollIntervalMinutes: 30 }, now);
    expect(toppedUp).toHaveLength(5);
    expect(toppedUp[0].groupId).toBe('g1');
  });

  it('adapts num_of_posts downward for quiet groups and avoids linear pollInterval explosion', () => {
    const { service } = createHarness();
    const cfg = { pollIntervalMinutes: 120 }; // previously multiplied limit by 4x!

    // Quiet group (0 new posts last run) -> drops to 2
    expect(
      service.computeAdaptiveNumOfPosts(
        {
          scrapeLimitPer30Min: 5,
          lastRunAt: new Date(),
          lastRunFetchedCount: 5,
          lastRunNewCount: 0,
          lastRunCapturedAll: true,
        },
        cfg,
        'scheduled',
      ),
    ).toBe(2);

    // Light group (1 new post last run) -> drops to 3
    expect(
      service.computeAdaptiveNumOfPosts(
        {
          scrapeLimitPer30Min: 5,
          lastRunAt: new Date(),
          lastRunFetchedCount: 5,
          lastRunNewCount: 1,
          lastRunCapturedAll: true,
        },
        cfg,
        'scheduled',
      ),
    ).toBe(3);

    // Saturated burst (lastRunCapturedAll = false) -> full baseLimit (5), NOT 20 (4x)
    expect(
      service.computeAdaptiveNumOfPosts(
        {
          scrapeLimitPer30Min: 5,
          lastRunAt: new Date(),
          lastRunFetchedCount: 5,
          lastRunNewCount: 5,
          lastRunCapturedAll: false,
        },
        cfg,
        'scheduled',
      ),
    ).toBe(5);
  });

  it('respects smartRotationEnabled toggle in config (off = all active groups, on = rotated subset)', async () => {
    const groups = Array.from({ length: 9 }, (_, i) => ({
      groupId: `g${i + 1}`,
      name: `Group ${i + 1}`,
      url: `https://www.facebook.com/groups/g${i + 1}/`,
      isActive: true,
      scrapeLimitPer30Min: 5,
      uniqueAccepted: 100,
      duplicateSkipped: 50,
      lastRunAt: new Date(Date.now() - 10 * 60_000),
      recentPostIds: [],
    }));
    const { configModel, getStoredConfig } = createHarness({
      pollIntervalMinutes: 30,
      smartRotationEnabled: false,
    });
    configModel.findOneAndUpdate = jest.fn(async (_filter: any, update: any) => {
      if (update?.$set) {
        Object.assign(getStoredConfig(), update.$set);
      }
      return getStoredConfig();
    });
    const groupModel: any = {
      countDocuments: jest.fn().mockResolvedValue(9),
      find: jest.fn(() => createChainableQuery(groups)),
    };
    const brightDataService: any = {
      triggerCollection: jest.fn().mockResolvedValue('sd_rot_test'),
      waitForSnapshot: jest.fn().mockResolvedValue(undefined),
      downloadSnapshot: jest.fn().mockResolvedValue([]),
    };
    const service = new FbIngestionService(
      configModel,
      groupModel,
      { findOne: jest.fn().mockResolvedValue(null), create: jest.fn() } as any,
      { find: jest.fn(() => createChainableQuery([])) } as any,
      { find: jest.fn(() => createChainableQuery([])) } as any,
      { findById: jest.fn() } as any,
      { findOne: jest.fn().mockResolvedValue({ role: 'admin' }) } as any,
      { create: jest.fn() } as any,
      brightDataService,
      {} as any,
      {} as any,
      {
        isPermanentGcsUrl: jest.fn().mockReturnValue(true),
        reuploadFbAvatar: jest.fn().mockResolvedValue(null),
      } as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    // 1. Default OFF -> full speed: runs all 9 groups (split into batches of 7 + 2)
    await (service as any).runActiveGroupsInternal(undefined, 30 * 60_000, 'scheduled');
    expect(brightDataService.triggerCollection).toHaveBeenCalledTimes(2);
    expect(brightDataService.triggerCollection.mock.calls[0][0]).toHaveLength(7);
    expect(brightDataService.triggerCollection.mock.calls[1][0]).toHaveLength(2);

    // 2. Toggle ON via updateConfig -> saves tokens: runs rotated subset (5 groups in 1 batch)
    brightDataService.triggerCollection.mockClear();
    await service.updateConfig({ smartRotationEnabled: true });
    expect(getStoredConfig().smartRotationEnabled).toBe(true);

    await (service as any).runActiveGroupsInternal(undefined, 30 * 60_000, 'scheduled');
    expect(brightDataService.triggerCollection).toHaveBeenCalledTimes(1);
    expect(brightDataService.triggerCollection.mock.calls[0][0]).toHaveLength(5);
  });
});
