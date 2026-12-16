import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  IsOptional,
  IsObject,
  IsString,
  MaxLength,
  IsInt,
  Min,
  Max,
  IsIn,
  IsArray,
  ArrayMaxSize,
} from 'class-validator';
import { Product } from '../products/schemas/product.schema';
import { Category } from '../categories/schemas/category.schema';
import { FilterField } from '../filter-fields/schemas/filter-field.schema';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserRole, UserPermission } from '../users/schemas/user.schema';
import {
  changes,
  completion,
  definitions,
  hierarchy,
  search,
  validKey,
  automatic,
  reserved,
  native,
} from './engine';
import type { Field, Rule } from './engine';

export class SearchDto {
  @IsOptional() @IsString() @MaxLength(100) categoryId?: string;
  @IsOptional() @IsString() @MaxLength(256) categoryName?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  subcategories?: string[];

  @IsOptional() @IsString() @MaxLength(150) search?: string;
  @IsOptional() @IsString() @MaxLength(80) warehouse?: string;
  @IsOptional()
  @IsIn(['price-asc', 'price-desc', 'name', 'popular'])
  sort?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  categoryUids?: string[];
  @IsOptional() @IsObject() filters?: Record<string, unknown>;
  @IsOptional() @IsInt() @Min(1) @Max(1000000) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}
class ValuesDto {
  @IsObject() values: Record<string, unknown>;
}
class ConfigDto {
  @IsObject() field: Field;
}
type Actor = { id: string; role: UserRole; permissions?: UserPermission[] };
@Injectable()
export class EditorGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const user = ctx.switchToHttp().getRequest<{ user: Actor }>().user;
    return (
      user?.role === UserRole.ADMIN ||
      (user?.role === UserRole.OPERATIONS &&
        Array.isArray(user.permissions) &&
        user.permissions.includes(UserPermission.EDIT_PRODUCTS))
    );
  }
}
@Injectable()
export class PublicSearch implements CanActivate {
  canActivate() {
    return true;
  }
}
const admin = UserRole.ADMIN,
  ops = UserRole.OPERATIONS;
const projection =
  'sku name price imageUrl barcode balanceCategoryUid productNameBrand countryOfOrigin activeIngredients strength dosageForm balanceRx packageWeightKg quantity reservedQuantity balanceStockBreakdown balanceDiscountAmount balanceDiscountPercent salesDiscountPercent filterValues';
@Controller('filter-fields/hybrid')
export class HybridController {
  constructor(
    @InjectModel(FilterField.name) private fields: Model<FilterField>,
    @InjectModel(Category.name) private categories: Model<Category>,
    @InjectModel(Product.name) private products: Model<Product>,
  ) {}
  private async config() {
    const [fields, categories] = await Promise.all([
      this.fields.find().lean(),
      this.categories
        .find(
          {
            balanceUid: { $type: 'string' },
            active: true,
            balanceRetired: { $ne: true },
          },
          'name balanceUid balanceParentUid',
        )
        .lean(),
    ]);
    const groups = categories.map((c) => ({
      uid: c.balanceUid!.toLowerCase(),
      parent: c.balanceParentUid?.toLowerCase(),
      name: c.name,
      id: String(c._id),
    }));
    return { groups, fields: definitions(fields) };
  }
  @Post('search')
  @UseGuards(PublicSearch)
  @Roles()
  async query(@Body() dto: SearchDto) {
    if (dto.limit === null || dto.page === null || dto.filters === null)
      throw new BadRequestException('Invalid query');
    const { groups, fields } = await this.config();
    // Legacy navigation may supply names. Resolve only unambiguous paths.
    const { paths } = hierarchy(groups);
    if (dto.filters && Object.keys(dto.filters).length > 100)
      throw new BadRequestException('Too many filters');
    let scope = dto.categoryId;
    function unique(name: string, parent?: string) {
      const matches = groups.filter(
        (g) =>
          g.name === name && (!parent || paths.get(g.uid)?.includes(parent)),
      );
      if (matches.length !== 1)
        throw new BadRequestException('Unknown or ambiguous category');
      return matches[0].uid;
    }
    if (!scope && dto.categoryName) scope = unique(dto.categoryName);
    if (scope && !paths.has(scope))
      throw new BadRequestException('Unknown category');
    const ids = dto.subcategories?.length
      ? dto.subcategories.map((n) => unique(n, scope))
      : scope
        ? [scope]
        : [];
    const descendants = [...paths.entries()]
      .filter(([, path]) => path.some((uid) => ids.includes(uid)))
      .flatMap(([uid]) => [uid, uid.toUpperCase()]);
    const products = await this.products
      .find(
        {
          active: true,
          ...(ids.length ? { balanceCategoryUid: { $in: descendants } } : {}),
        },
        dto.warehouse
          ? projection
          : projection.replace('balanceStockBreakdown', ''),
      )
      .lean();
    return search(products, groups, fields, dto);
  }
  @Get('management/config')
  @UseGuards(JwtAuthGuard, RolesGuard, EditorGuard)
  @Roles(admin, ops)
  async management(@Req() req: { user: Actor }) {
    const { groups, fields } = await this.config();
    const { paths } = hierarchy(groups);
    const rows = await this.products.find({}, projection).lean();
    const stats = search(
      rows,
      groups,
      fields.map((f) => ({
        ...f,
        visible: true,
        isActive: true,
        rules: [],
        aliases: {},
      })),
      { limit: 1 },
    );
    return {
      canConfigure: req.user.role === admin,
      fields: fields.map(
        ({
          key,
          type,
          label,
          options,
          sortOrder,
          isActive,
          unit,
          visible,
          automatic,
          rules,
          aliases,
        }) => ({
          key,
          type,
          label,
          options,
          sortOrder,
          isActive,
          unit,
          visible,
          automatic,
          rules,
          aliases,
        }),
      ),
      groups: groups.map((g) => ({ ...g, path: paths.get(g.uid) || [] })),
      facets: stats.facets,
      products: rows.map((p) => {
        const path = paths.get(p.balanceCategoryUid?.toLowerCase() || '') || [];
        const values = p.filterValues || {};
        const derived = automatic(p, path);
        return {
          id: String(p._id),
          sku: p.sku,
          path,
          derived,
          ...completion(fields, path, values),
          conflicts: Object.keys(values).filter((k) => reserved.has(k)),
          values: Object.fromEntries(
            Object.entries(values).filter(([k]) =>
              fields.some((f) => !f.automatic && f.key === k),
            ),
          ),
        };
      }),
    };
  }
  @Patch('values/:id')
  @UseGuards(JwtAuthGuard, RolesGuard, EditorGuard)
  @Roles(admin, ops)
  async assign(@Param('id') id: string, @Body() dto: ValuesDto) {
    if (!/^[a-f0-9]{24}$/i.test(id)) throw new BadRequestException();
    const [p, { groups, fields }] = await Promise.all([
      this.products.findById(id, 'balanceCategoryUid').lean(),
      this.config(),
    ]);
    if (!p) throw new NotFoundException();
    const path =
      hierarchy(groups).paths.get(p.balanceCategoryUid?.toLowerCase() || '') ||
      [];
    const update = changes(fields, path, dto.values);
    if (!Object.keys(update).length) throw new BadRequestException();
    const result = await this.products.updateOne(
      { _id: id, balanceCategoryUid: p.balanceCategoryUid ?? null },
      update,
    );
    if (!result.matchedCount) throw new BadRequestException('Reload category');
    return { ok: true };
  }
  @Put('definitions/:key')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(admin)
  async configure(
    @Param('key') key: string,
    @Body() dto: ConfigDto,
    @Req() req: { user: Actor },
  ) {
    const { fields, groups } = await this.config();
    const existing = fields.find((x) => x.key === key);
    const {
      label,
      type,
      options,
      sortOrder,
      isActive,
      visible = true,
      rules = [],
      unit = '',
      aliases = {},
    } = dto.field;
    if (
      Object.keys(dto.field).some(
        (k) =>
          ![
            'key',
            'label',
            'type',
            'options',
            'sortOrder',
            'isActive',
            'visible',
            'rules',
            'unit',
            'aliases',
            'automatic',
          ].includes(k),
      )
    )
      throw new BadRequestException('Unknown field property');
    const str = (s: unknown) =>
      typeof s === 'string' && s.trim().length > 0 && s.length <= 255;
    const order = (n: number) => Number.isSafeInteger(n) && n >= 0;
    const bool = (v: unknown) => typeof v === 'boolean';
    const allowed = new Set(['*', ...hierarchy(groups).paths.keys()]);
    if (
      !validKey(key) ||
      key !== dto.field.key ||
      (!existing && reserved.has(key)) ||
      !str(label) ||
      !['range', 'select', 'multi', 'boolean'].includes(type) ||
      (existing && type !== existing.type) ||
      !order(sortOrder) ||
      !bool(isActive) ||
      !bool(visible) ||
      typeof unit !== 'string' ||
      unit.length > 24 ||
      !Array.isArray(options) ||
      options.some((s) => !str(s)) ||
      new Set(options.map((s) => s.trim().toLowerCase())).size !==
        options.length ||
      !Array.isArray(rules) ||
      rules.some(
        (r: Rule) =>
          !r ||
          (!allowed.has(r.uid) &&
            !existing?.rules?.some((prev) => prev.uid === r.uid)) ||
          !bool(r.enabled) ||
          !bool(r.required) ||
          !bool(r.visible) ||
          !order(r.order),
      ) ||
      new Set(rules.map((r) => r.uid)).size !== rules.length ||
      !aliases ||
      typeof aliases !== 'object' ||
      Array.isArray(aliases) ||
      Object.entries(aliases).some(
        ([k, v]) =>
          !str(k) || /[.$]/.test(k) || k in Object.prototype || !str(v),
      )
    )
      throw new BadRequestException('Invalid definition');
    const automatic = native.some((a) => a[0] === key);
    if (
      Object.keys(aliases).length &&
      (!automatic || type !== 'multi' || key === 'category')
    )
      throw new BadRequestException('Invalid alias');
    if (
      existing &&
      existing.options.some((option) => !options.includes(option)) &&
      !automatic
    ) {
      const removed = existing.options.filter(
        (option) => !options.includes(option),
      );
      if (
        await this.products.exists({
          ['filterValues.' + key]: { $in: removed },
        })
      )
        throw new BadRequestException(
          'Archive the definition or migrate assigned options first',
        );
    }
    const patch = {
      label: label.trim(),
      type,
      options: automatic ? [] : options.map((v) => v.trim()),
      sortOrder,
      isActive,
      visible,
      unit,
      automatic,
      aliases,
      rules: rules.map(({ uid, enabled, required, order, visible }) => ({
        uid,
        enabled,
        required,
        order,
        visible,
      })),
    };
    await this.fields.updateOne(
      { key },
      {
        $set: patch,
        $push: {
          history: { at: new Date(), by: req.user.id, definition: patch },
        },
      },
      { upsert: true, runValidators: true },
    );
    return { ok: true };
  }
}
