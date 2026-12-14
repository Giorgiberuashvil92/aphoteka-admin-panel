import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ProductDocument = HydratedDocument<Product>;
export type ProductGroupDocument = HydratedDocument<ProductGroup>;
export type ProductVariantDocument = HydratedDocument<ProductVariant>;
export type ProductStrengthDocument = HydratedDocument<ProductStrength>;

// ProductGroup - იერარქიის ზედა დონე (Generic Name)
@Schema({ timestamps: true })
export class ProductGroup {
  @Prop({ required: true })
  genericName: string;

  @Prop()
  description?: string;

  @Prop()
  category?: string;

  @Prop({ default: true })
  active: boolean;
}

export const ProductGroupSchema = SchemaFactory.createForClass(ProductGroup);
ProductGroupSchema.set('toJSON', {
  transform: (doc: any, ret: any) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});
ProductGroupSchema.set('toObject', {
  transform: (doc: any, ret: any) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

@Schema({ timestamps: true })
export class ProductVariant {
  @Prop({ type: Types.ObjectId, ref: 'ProductGroup', required: true })
  productGroupId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ProductGroup' })
  productGroup?: ProductGroup;

  @Prop({ required: true })
  countryOfOrigin: string;

  @Prop()
  manufacturer?: string;

  @Prop({ default: true })
  active: boolean;
}

export const ProductVariantSchema =
  SchemaFactory.createForClass(ProductVariant);
ProductVariantSchema.set('toJSON', {
  transform: (doc: any, ret: any) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});
ProductVariantSchema.set('toObject', {
  transform: (doc: any, ret: any) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

@Schema({ timestamps: true })
export class ProductStrength {
  @Prop({ type: Types.ObjectId, ref: 'ProductVariant', required: true })
  productVariantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ProductVariant' })
  productVariant?: ProductVariant;

  @Prop({ required: true })
  strength: string;

  @Prop({ required: true })
  dosageForm: string;

  @Prop({ default: true })
  active: boolean;
}

export const ProductStrengthSchema =
  SchemaFactory.createForClass(ProductStrength);
ProductStrengthSchema.set('toJSON', {
  transform: (doc: any, ret: any) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});
ProductStrengthSchema.set('toObject', {
  transform: (doc: any, ret: any) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

@Schema({ timestamps: true })
export class Product {
  @Prop({type:Boolean}) balanceRx?:boolean;
  @Prop({type:Number}) packageWeightKg?:number;

  @Prop({ type: Types.ObjectId, ref: 'ProductStrength' })
  productStrengthId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ProductStrength' })
  productStrength?: ProductStrength;

  @Prop({ required: true })
  name: string;

  @Prop()
  description?: string;

  @Prop({ required: true, type: Number })
  price: number;

  @Prop({ default: true })
  active: boolean;

  /** მთავარი კატეგორია (ადმინის კატეგორიების სიიდან) */
  @Prop()
  mainCategory?: string;

  /** Therapeutic Class — მხოლოდ მედიკამენტებისთვის (Balance-დან) */
  @Prop()
  category?: string;

  /** საბკატეგორია — ადმინის საბკატეგორიების სიიდან */
  @Prop()
  subcategory?: string;

  @Prop()
  imageUrl?: string;

  @Prop({ required: true, unique: true })
  sku: string;

  @Prop()
  internalSku?: string;

  @Prop()
  packSize?: string;

  @Prop({ unique: true, sparse: true })
  barcode?: string;

  @Prop()
  unitOfMeasure?: string;

  @Prop()
  genericName?: string;

  @Prop()
  countryOfOrigin?: string;

  @Prop()
  manufacturer?: string;

  @Prop()
  strength?: string;

  @Prop()
  dosageForm?: string;

  @Prop()
  productCode?: string; // საქონლის კოდი

  @Prop({ type: Number })
  quantity?: number; // რაოდენობა (Balance Exchange/Stocks ჯამი)

  @Prop({ type: Boolean })
  prescriptionRequired?: boolean;

  @Prop({ type: Number })
  reorderLevel?: number;

  @Prop({ type: Number })
  reservedQuantity?: number; // დარეზერვებული (Balance Reserve ჯამი)

  /** Balance Exchange Items ნომენკლატურის `uid` — რეალიზაციის `Item`, ItemsSeries `Item` */
  @Prop()
  balanceNomenclatureItemUid?: string;

  /** Balance Exchange Items ჯგუფის `uid` — კატეგორიის/group discount-ებისთვის */
  @Prop()
  balanceCategoryUid?: string;

  @Prop()
  balanceInventoriesAccount?: string;

  @Prop()
  balanceExpensesAccount?: string;

  @Prop()
  balanceRevenuesAccount?: string;

  @Prop()
  balanceVatPayableAccount?: string;

  @Prop()
  balanceVatRateUid?: string;

  /** Balance Exchange/Discounts — პროცენტი (მთლიანი რიცხვი, მაგ. 15) */
  @Prop({ type: Number })
  balanceDiscountPercent?: number;

  @Prop({ min: 0, max: 100 })
  salesDiscountPercent?: number;

  /** Balance — ფიქსირებული ფასდაკლების თანხა (ერთეულზე, ვალუტა რაც Balance-შია) */
  @Prop({ type: Number })
  balanceDiscountAmount?: number;

  @Prop()
  balanceDiscountName?: string;

  @Prop()
  balanceDiscountUid?: string;

  @Prop({ type: Number })
  balanceDiscountRulePercent?: number;

  @Prop({ type: Number })
  balanceDiscountRuleAmount?: number;

  @Prop()
  balanceDiscountCondition?: string;

  @Prop()
  balanceDiscountStartDate?: string;

  @Prop()
  balanceDiscountEndDate?: string;

  @Prop()
  balanceDiscountSchedule?: string;

  @Prop()
  balanceDiscountComments?: string;

  @Prop({ type: Number })
  balanceDiscountMinOrderAmount?: number;

  @Prop()
  balanceLoyaltyCardType?: string;

  @Prop()
  balancePointsAccrualMethod?: string;

  @Prop({ type: Number })
  balancePointsValue?: number;

  @Prop({
    type: [
      {
        balanceWarehouseUuid: { type: String, required: true },
        balanceBranchUuid: { type: String },
        balanceWarehouseName: { type: String },
        quantity: { type: Number, required: true },
        reserve: { type: Number, required: true },
        seriesUuid: { type: String },
      },
    ],
  })
  balanceStockBreakdown?: Array<{
    balanceWarehouseUuid: string;
    balanceBranchUuid?: string;
    balanceWarehouseName?: string;
    quantity: number;
    reserve: number;
    seriesUuid?: string;
  }>;

  @Prop({
    type: [
      {
        seriesNumber: { type: String },
        seriesUuid: { type: String },
        quantity: { type: Number },
        expiryDate: { type: String },
        warehouseUuid: { type: String },
      },
    ],
  })
  balanceItemSeries?: Array<{
    seriesNumber?: string;
    seriesUuid?: string;
    quantity?: number;
    expiryDate?: string;
    warehouseUuid?: string;
  }>;

  @Prop({ type: Number })
  totalPrice?: number; // საქონლის ფასი (quantity * price)

  @Prop()
  taxation?: string; // დაბეგვრა

  @Prop()
  invoiceNumber?: string; // ზედნადების ნომერი

  @Prop()
  buyer?: string; // მყიდველი

  @Prop()
  seller?: string; // გამყიდველი

  @Prop({ type: Date })
  activationDate?: Date; // გააქტიურების თარიღი

  @Prop({ type: Date })
  transportStartDate?: Date; // ტრანსპორტირების დაწყების თარიღი

  @Prop()
  certificateNumber?: string; // ფირნიშის ან ცნობის ნომერი

  @Prop()
  documentNumber?: string; // დოკუმენტის N

  @Prop()
  serialNumber?: string; // სერიის ნომერი

  @Prop({ type: Date })
  expiryDate?: Date; // ვარგისიანობის ვადა

  @Prop()
  packagingType?: string; // შეფუთვის სახეობა

  @Prop()
  productNameBrand?: string; // Product name (brand)

  @Prop()
  activeIngredients?: string; // აქტიური ნივთიერებები

  @Prop()
  usage?: string; // გამოყენება

  @Prop({ type: [String], default: [] })
  sideEffects?: string[]; // გვერდითი მოვლენები

  @Prop({ type: [String], default: [] })
  contraindications?: string[]; // უკუჩვენებები

  @Prop()
  storageConditions?: string; // შენახვის პირობები

  /** ადმინის ფილტრებიდან მინიჭებული მნიშვნელობები — key → string | string[] | boolean */
  @Prop({ type: Object, default: {} })
  filterValues?: Record<string, string | string[] | boolean>;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
ProductSchema.index({active:1,balanceCategoryUid:1,sku:1});

// Transform _id to id for both JSON and Object responses
const transformId = (doc: any, ret: any) => {
  ret.id = ret._id.toString();
  delete ret._id;
  delete ret.__v;
  return ret;
};

ProductSchema.set('toJSON', {
  transform: transformId,
});

ProductSchema.set('toObject', {
  transform: transformId,
});
