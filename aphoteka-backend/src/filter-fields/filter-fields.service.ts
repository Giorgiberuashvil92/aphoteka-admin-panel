import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  FilterField,
  FilterFieldDocument,
} from './schemas/filter-field.schema';
import { CreateFilterFieldDto } from './dto/create-filter-field.dto';
import { UpdateFilterFieldDto } from './dto/update-filter-field.dto';

@Injectable()
export class FilterFieldsService {
  constructor(
    @InjectModel(FilterField.name)
    private filterFieldModel: Model<FilterFieldDocument>,
  ) {}

  findAll(): Promise<FilterField[]> {
    return this.filterFieldModel
      .find()
      .select('-rules -aliases -history')
      .sort({ sortOrder: 1, label: 1 })
      .exec();
  }

  findActive(): Promise<FilterField[]> {
    return this.filterFieldModel
      .find({ isActive: true, visible: { $ne: false } })
      .select('-rules -aliases -history')
      .sort({ sortOrder: 1, label: 1 })
      .exec();
  }

  findOne(id: string): Promise<FilterField | null> {
    return this.filterFieldModel
      .findById(id)
      .select('-rules -aliases -history')
      .exec();
  }

  async create(dto: CreateFilterFieldDto): Promise<FilterField> {
    const existing = await this.filterFieldModel
      .findOne({ key: dto.key.trim() })
      .exec();
    if (existing) {
      throw new ConflictException(
        `Filter field with key "${dto.key}" already exists`,
      );
    }
    return this.filterFieldModel.create({
      ...dto,
      key: dto.key.trim(),
      options: dto.options ?? [],
    });
  }

  async update(
    id: string,
    dto: UpdateFilterFieldDto,
  ): Promise<FilterField | null> {
    const current = await this.findOne(id);
    if (!current) return null;
    if (
      current.automatic ||
      (dto.key && dto.key.trim() !== current.key) ||
      (dto.type && dto.type !== current.type)
    )
      throw new ConflictException('A migration is required');
    if (dto.key) {
      const existing = await this.filterFieldModel
        .findOne({ key: dto.key.trim(), _id: { $ne: id } })
        .exec();
      if (existing) {
        throw new ConflictException(
          `Filter field with key "${dto.key}" already exists`,
        );
      }
    }
    const patch = { ...dto };
    if (patch.key) patch.key = patch.key.trim();
    return this.filterFieldModel
      .findByIdAndUpdate(id, patch, { new: true })
      .exec();
  }

  remove(id: string): Promise<FilterField | null> {
    return this.filterFieldModel
      .findByIdAndUpdate(id, { isActive: false }, { new: true })
      .exec();
  }
}
