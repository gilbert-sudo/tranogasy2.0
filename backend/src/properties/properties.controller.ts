import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import {
  extractOptionalVerifiedToken,
  extractRequiredVerifiedToken,
} from '../common/auth.util';
import { getPublicMarketsCatalog } from '../common/markets.config';
import { PropertiesCatalogCacheService } from './properties-catalog-cache.service';
import { PropertiesService } from './properties.service';

@Controller('api/properties')
export class PropertiesController {
  constructor(
    private readonly propertiesService: PropertiesService,
    private readonly catalogCache: PropertiesCatalogCacheService,
    private readonly configService: ConfigService,
  ) {}

  private extractOptionalViewerId(
    authTokenHeader?: string,
    authHeader?: string,
  ): string | undefined {
    const verified = extractOptionalVerifiedToken(
      this.configService,
      authTokenHeader,
      authHeader,
    );
    return verified?.userId || undefined;
  }

  @Get('markets')
  getMarkets(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=900');
    return {
      markets: getPublicMarketsCatalog(),
    };
  }

  /**
   * Ultra-fast pre-compressed in-RAM map catalog snapshot (<5ms, zero MongoDB queries on hit).
   * Supports conditional revalidation via `If-None-Match` header OR `?etag=` query param
   * (the query param avoids CORS preflight on cross-origin GET requests).
   */
  @Get('map-index')
  async getMapIndex(
    @Query('market') market: string | undefined,
    @Query('etag') queryEtag: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const snapshot = await this.catalogCache.getMarketSnapshot(market);

    res.setHeader('ETag', snapshot.etag);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('X-Catalog-Version', String(snapshot.version));
    res.setHeader('X-Catalog-Count', String(snapshot.payload.counts.total));

    const clientEtagHeader = String(req.headers['if-none-match'] || '').trim();
    const clientEtag = clientEtagHeader || String(queryEtag || '').trim();
    if (clientEtag && clientEtag === snapshot.etag) {
      return res.status(HttpStatus.NOT_MODIFIED).end();
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
    if (acceptEncoding.includes('br')) {
      res.setHeader('Content-Encoding', 'br');
      return res.status(HttpStatus.OK).send(snapshot.brotliBuffer);
    }
    if (acceptEncoding.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      return res.status(HttpStatus.OK).send(snapshot.gzipBuffer);
    }

    return res.status(HttpStatus.OK).send(snapshot.rawBuffer);
  }

  /**
   * Incremental delta endpoint for returning Web & Mobile clients (<2KB when only a few listings changed).
   */
  @Get('map-index/delta')
  async getMapIndexDelta(
    @Query('market') market: string | undefined,
    @Query('since') since: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const sinceMs = since ? Number(since) : 0;
    const delta = await this.catalogCache.getMarketDelta(market, sinceMs);
    res.setHeader('ETag', delta.etag);
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.setHeader('X-Catalog-Version', String(delta.version));
    return delta;
  }

  @Get()
  async getPaginatedProperties(
    @Query('page') page: string,
    @Query('limit') limit: string,
    @Query('market') market?: string,
    @Headers('x-auth-token') authToken?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const resolvedViewer = this.extractOptionalViewerId(authToken, authHeader);
    return this.propertiesService.getPaginatedProperties(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
      resolvedViewer,
      market,
    );
  }

  @Get('latest')
  async getLatestProperties(
    @Query('limit') limit: string,
    @Query('market') market?: string,
    @Headers('x-auth-token') authToken?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const resolvedViewer = this.extractOptionalViewerId(authToken, authHeader);
    return this.propertiesService.getLatestProperties(
      limit ? parseInt(limit, 10) : 10,
      resolvedViewer,
      market,
    );
  }

  @Get('search')
  async searchProperties(
    @Query() query: Record<string, any>,
    @Headers('x-auth-token') authToken?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const resolvedViewer = this.extractOptionalViewerId(authToken, authHeader);
    return this.propertiesService.searchProperties(query, resolvedViewer);
  }

  @Get('sitemap')
  async getSitemapEntries(
    @Query('limit') limit?: string,
    @Query('market') market?: string,
  ) {
    const parsedLimit = limit ? parseInt(limit, 10) : 10000;
    return this.propertiesService.getSitemapEntries(parsedLimit, market);
  }

  @Get('claimable')
  async getClaimableProperties(
    @Headers('x-auth-token') authToken?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const verified = extractRequiredVerifiedToken(
      this.configService,
      authToken,
      authHeader,
    );
    return this.propertiesService.findClaimableForUser(verified.userId);
  }

  @Post('claim')
  async claimProperties(
    @Body()
    body: {
      propertyIds?: string[];
      adoptUsername?: boolean;
      adoptAvatar?: boolean;
    },
    @Headers('x-auth-token') authToken?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const verified = extractRequiredVerifiedToken(
      this.configService,
      authToken,
      authHeader,
    );
    if (!Array.isArray(body?.propertyIds) || body.propertyIds.length === 0) {
      throw new BadRequestException('Veuillez sélectionner au moins une annonce à réclamer.');
    }
    return this.propertiesService.claimProperties(verified.userId, body);
  }

  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @Headers('x-auth-token') authToken?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const resolvedViewer = this.extractOptionalViewerId(authToken, authHeader);
    return this.propertiesService.findOne(id, resolvedViewer);
  }

  @Post()
  async create(
    @Body() createPropertyDto: any,
    @Headers('x-auth-token') authToken?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const verified = extractRequiredVerifiedToken(
      this.configService,
      authToken,
      authHeader,
    );
    const safeDto =
      createPropertyDto && typeof createPropertyDto === 'object'
        ? { ...createPropertyDto }
        : {};
    delete safeDto.created_at;
    delete safeDto.updated_at;
    safeDto.owner = verified.userId;
    return this.propertiesService.create(safeDto);
  }
}
