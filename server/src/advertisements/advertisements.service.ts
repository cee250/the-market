import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthUser } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';
import { advertisementPaymentStatus, type AdvertisementPaymentStatus } from './advertisement-payment';

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
}

const LOCAL_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/** server/uploads/advertisements — kept in step with the static mount in main.ts. */
export function advertisementsUploadsDir() {
  return join(__dirname, '..', '..', 'uploads', 'advertisements');
}

export interface AdvertisementInput {
  advertiserName: string;
  title: string;
  imageUrl: string;
  linkUrl?: string | null;
  amount: number;
  amountPaid?: number;
  currency?: string;
  expiresAt?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  adminNote?: string | null;
}

export type AdvertisementUpdateInput = Partial<AdvertisementInput>;

export interface AdvertisementDto {
  id: string;
  advertiserName: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  amount: number;
  amountPaid: number;
  /** Agreed price less what has been received; negative means overpaid. */
  balance: number;
  currency: string;
  paymentStatus: AdvertisementPaymentStatus;
  expiresAt: string | null;
  expired: boolean;
  isActive: boolean;
  sortOrder: number;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Public shape: no pricing or internal notes leave the server. */
export interface PublicAdvertisementDto {
  id: string;
  advertiserName: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  sortOrder: number;
}

interface AdvertisementRow {
  id: string;
  advertiser_name: string;
  title: string;
  image_url: string;
  link_url: string | null;
  amount: number;
  amount_paid: number;
  currency: string;
  expires_at: string | Date | null;
  is_active: boolean;
  sort_order: number;
  admin_note: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

@Injectable()
export class AdvertisementsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  /** Slides currently eligible for the storefront: switched on and not past their end date. */
  async listPublic(): Promise<PublicAdvertisementDto[]> {
    return this.guardMissingTable(() => this.listPublicRows());
  }

  private async listPublicRows(): Promise<PublicAdvertisementDto[]> {
    const rows = (await this.db
      .connection('advertisements')
      .where({ is_active: true })
      .where((builder) => builder.whereNull('expires_at').orWhere('expires_at', '>', new Date()))
      .orderBy([{ column: 'sort_order', order: 'asc' }, { column: 'created_at', order: 'asc' }])) as AdvertisementRow[];
    return rows.map((row) => ({
      id: row.id,
      advertiserName: row.advertiser_name,
      title: row.title,
      imageUrl: row.image_url,
      linkUrl: row.link_url,
      sortOrder: row.sort_order,
    }));
  }

  /** Every placement for the admin console, including expired and unpaid ones. */
  async listAdmin(admin: AuthUser): Promise<AdvertisementDto[]> {
    return this.guardMissingTable(() => this.listAdminRows(admin));
  }

  private async listAdminRows(admin: AuthUser): Promise<AdvertisementDto[]> {
    this.assertAdmin(admin);
    const rows = (await this.db
      .connection('advertisements')
      .orderBy([{ column: 'sort_order', order: 'asc' }, { column: 'created_at', order: 'desc' }])) as AdvertisementRow[];
    return rows.map((row) => this.toDto(row));
  }

  async create(admin: AuthUser, input: AdvertisementInput): Promise<AdvertisementDto> {
    return this.guardMissingTable(() => this.createRow(admin, input));
  }

  private async createRow(admin: AuthUser, input: AdvertisementInput): Promise<AdvertisementDto> {
    this.assertAdmin(admin);
    const data = this.validateCreate(input);
    if (data.sortOrder === undefined) {
      const max = await this.db.connection('advertisements').max('sort_order as max').first();
      data.sortOrder = Number(max?.max ?? -1) + 1;
    }
    data.row.sort_order = data.sortOrder;
    const [row] = await this.db.connection('advertisements').insert(data.row).returning('*');
    await this.db.connection('audit_logs').insert({ actor_id: admin.id, action: 'ADVERTISEMENT_CREATED', entity: 'advertisement', entity_id: row.id, metadata: { advertiserName: row.advertiser_name, title: row.title } });
    return this.toDto(row);
  }

  /**
   * Every field stays editable after creation — amounts received, the
   * end date and the picture itself can all be corrected at any time.
   * Only fields present in the input are changed.
   */
  async update(admin: AuthUser, id: string, input: AdvertisementUpdateInput): Promise<AdvertisementDto> {
    return this.guardMissingTable(() => this.updateRow(admin, id, input));
  }

  private async updateRow(admin: AuthUser, id: string, input: AdvertisementUpdateInput): Promise<AdvertisementDto> {
    this.assertAdmin(admin);
    const existing = await this.db.connection('advertisements').where({ id }).first();
    if (!existing) throw new NotFoundException('Advertisement not found');

    const patch: Record<string, unknown> = { updated_at: this.db.connection.fn.now() };
    if (input.advertiserName !== undefined) patch.advertiser_name = this.requiredText(input.advertiserName, 'Advertiser name');
    if (input.title !== undefined) patch.title = this.requiredText(input.title, 'Title');
    if (input.imageUrl !== undefined) patch.image_url = this.requiredText(input.imageUrl, 'Image');
    if (input.linkUrl !== undefined) patch.link_url = input.linkUrl?.trim() ? input.linkUrl.trim() : null;
    if (input.amount !== undefined) patch.amount = this.money(input.amount, 'Amount');
    if (input.amountPaid !== undefined) patch.amount_paid = this.money(input.amountPaid, 'Amount paid');
    if (input.currency !== undefined) patch.currency = input.currency?.trim().toUpperCase() || 'RWF';
    if (input.expiresAt !== undefined) patch.expires_at = this.expiryDate(input.expiresAt);
    if (input.isActive !== undefined) patch.is_active = Boolean(input.isActive);
    if (input.sortOrder !== undefined) patch.sort_order = this.sortOrder(input.sortOrder);
    if (input.adminNote !== undefined) patch.admin_note = input.adminNote?.trim() || null;

    const [row] = await this.db.connection('advertisements').where({ id }).update(patch).returning('*');
    await this.db.connection('audit_logs').insert({ actor_id: admin.id, action: 'ADVERTISEMENT_UPDATED', entity: 'advertisement', entity_id: id, metadata: { advertiserName: row.advertiser_name, title: row.title } });
    return this.toDto(row);
  }

  async remove(admin: AuthUser, id: string): Promise<{ deleted: true }> {
    return this.guardMissingTable(() => this.removeRow(admin, id));
  }

  private async removeRow(admin: AuthUser, id: string): Promise<{ deleted: true }> {
    this.assertAdmin(admin);
    const existing = await this.db.connection('advertisements').where({ id }).first();
    if (!existing) throw new NotFoundException('Advertisement not found');
    await this.db.connection('advertisements').where({ id }).del();
    await this.db.connection('audit_logs').insert({ actor_id: admin.id, action: 'ADVERTISEMENT_DELETED', entity: 'advertisement', entity_id: id, metadata: { advertiserName: existing.advertiser_name, title: existing.title } });
    return { deleted: true };
  }

  /** Signed Cloudinary upload for advertisement pictures (admin-only, mirrors vendor product uploads). */
  async signCloudinaryUpload(admin: AuthUser) {
    this.assertAdmin(admin);
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    if (!cloudName || !apiKey || !this.config.get<string>('CLOUDINARY_API_SECRET')) throw new ServiceUnavailableException('Cloudinary upload is not configured');
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'market/advertisements/admin';
    const serialized = `folder=${folder}&timestamp=${timestamp}`;
    const signature = createHash('sha1').update(`${serialized}${this.config.get<string>('CLOUDINARY_API_SECRET')}`).digest('hex');
    return { cloudName, apiKey, timestamp, folder, signature, uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload` };
  }

  /**
   * Fallback picture storage for deployments without Cloudinary
   * (local/preview): files land in server/uploads/advertisements and
   * are served by the API at /api/uploads/advertisements/<file>.
   * Production should configure Cloudinary for persistent storage.
   */
  async uploadLocalImage(admin: AuthUser, file?: UploadedImage) {
    this.assertAdmin(admin);
    if (process.env.NETLIFY || process.env.NETLIFY_FUNCTION_NAME) {
      throw new ServiceUnavailableException('Cloudinary is not configured on this server and local file storage is unavailable in this deployment — set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET');
    }
    if (!file?.buffer?.length) throw new BadRequestException('No image file was provided');
    const extension = LOCAL_IMAGE_EXTENSIONS[file.mimetype];
    if (!extension) throw new BadRequestException('Only JPG, PNG, WebP, GIF or AVIF images are supported');
    const dir = advertisementsUploadsDir();
    const filename = `${randomUUID()}.${extension}`;
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, filename), file.buffer);
    } catch {
      throw new ServiceUnavailableException('Local image storage is not available on this server — configure Cloudinary instead');
    }
    return { url: `/api/uploads/advertisements/${filename}` };
  }

  private validateCreate(input: AdvertisementInput) {
    const row: Record<string, unknown> = {
      advertiser_name: this.requiredText(input.advertiserName, 'Advertiser name'),
      title: this.requiredText(input.title, 'Title'),
      image_url: this.requiredText(input.imageUrl, 'Image'),
      link_url: input.linkUrl?.trim() || null,
      amount: this.money(input.amount, 'Amount'),
      amount_paid: input.amountPaid === undefined ? 0 : this.money(input.amountPaid, 'Amount paid'),
      currency: input.currency?.trim().toUpperCase() || 'RWF',
      expires_at: input.expiresAt === undefined ? null : this.expiryDate(input.expiresAt),
      is_active: input.isActive === undefined ? true : Boolean(input.isActive),
      admin_note: input.adminNote?.trim() || null,
    };
    const sortOrder = input.sortOrder === undefined ? undefined : this.sortOrder(input.sortOrder);
    return { row, sortOrder };
  }

  private toDto(row: AdvertisementRow): AdvertisementDto {
    const amount = Number(row.amount);
    const amountPaid = Number(row.amount_paid);
    const expiresAt = row.expires_at ? new Date(row.expires_at) : null;
    return {
      id: row.id,
      advertiserName: row.advertiser_name,
      title: row.title,
      imageUrl: row.image_url,
      linkUrl: row.link_url,
      amount,
      amountPaid,
      balance: amount - amountPaid,
      currency: row.currency,
      paymentStatus: advertisementPaymentStatus(amount, amountPaid),
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      expired: expiresAt !== null && expiresAt.getTime() <= Date.now(),
      isActive: row.is_active,
      sortOrder: row.sort_order,
      adminNote: row.admin_note,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  /**
   * A deployment that has the new code but has not run migrations yet
   * fails every query with Postgres 42P01 (relation does not exist),
   * which Nest otherwise surfaces as a bare "Internal server error".
   * Translate that one error into an actionable message.
   */
  private async guardMissingTable<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if ((error as { code?: string })?.code === '42P01') {
        throw new ServiceUnavailableException('The advertisements table is missing on this API — run database migrations (npm run db:migrate -w server), then reload.');
      }
      throw error;
    }
  }

  private assertAdmin(user: AuthUser) {
    if (user.role !== 'ADMIN') throw new ForbiddenException('Only admins can manage advertisements');
  }

  private requiredText(value: string | undefined, label: string) {
    const trimmed = value?.trim() ?? '';
    if (trimmed.length < 2) throw new BadRequestException(`${label} is required`);
    return trimmed;
  }

  private money(value: number, label: string) {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) throw new BadRequestException(`${label} must be a whole number of 0 or more`);
    return value;
  }

  private sortOrder(value: number) {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) throw new BadRequestException('Slide order must be a whole number of 0 or more');
    return value;
  }

  private expiryDate(value: string | null) {
    if (value === null || value === '') return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Expiry date is invalid');
    return date;
  }
}
