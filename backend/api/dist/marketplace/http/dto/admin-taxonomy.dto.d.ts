import { AttributeDataType } from '@prisma/client';
export declare class CategoryCreateDto {
    slug: string;
    name: string;
    sortOrder?: number;
    isActive?: boolean;
}
export declare class CategoryUpdateDto {
    slug?: string;
    name?: string;
    sortOrder?: number;
    isActive?: boolean;
}
export declare class TypeCreateDto extends CategoryCreateDto {
    categoryId: string;
}
export declare class TypeUpdateDto extends CategoryUpdateDto {
    categoryId?: string;
}
export declare class MakeCreateDto {
    slug: string;
    name: string;
    isActive?: boolean;
}
export declare class MakeUpdateDto {
    slug?: string;
    name?: string;
    isActive?: boolean;
}
export declare class ModelCreateDto {
    makeId: string;
    categoryId?: string | null;
    slug: string;
    name: string;
    isActive?: boolean;
}
export declare class ModelUpdateDto {
    makeId?: string;
    categoryId?: string | null;
    slug?: string;
    name?: string;
    isActive?: boolean;
}
export declare class BodyTypeCreateDto {
    slug: string;
    name: string;
    categoryId?: string | null;
    sortOrder?: number;
    isActive?: boolean;
}
export declare class BodyTypeUpdateDto {
    slug?: string;
    name?: string;
    categoryId?: string | null;
    sortOrder?: number;
    isActive?: boolean;
}
export declare class AttributeOptionInputDto {
    value: string;
    label: string;
    sortOrder?: number;
}
export declare class AttributeCreateDto {
    key: string;
    label: string;
    dataType: AttributeDataType;
    categoryId?: string | null;
    unit?: string | null;
    isFilterable?: boolean;
    sortOrder?: number;
    isActive?: boolean;
    options?: AttributeOptionInputDto[];
}
export declare class AttributeUpdateDto {
    key?: string;
    label?: string;
    categoryId?: string | null;
    unit?: string | null;
    isFilterable?: boolean;
    sortOrder?: number;
    isActive?: boolean;
}
export declare class AttributeOptionCreateDto extends AttributeOptionInputDto {
}
export declare class AttributeOptionUpdateDto {
    value?: string;
    label?: string;
    sortOrder?: number;
}
export declare class TaxonomyIdParamDto {
    id: string;
}
export declare class AttributeOptionParamDto extends TaxonomyIdParamDto {
    optionId: string;
}
export declare class AdminCategoryDto {
    id: string;
    slug: string;
    name: string;
    sortOrder: number;
    isActive: boolean;
}
export declare class AdminTypeDto extends AdminCategoryDto {
    categoryId: string;
}
export declare class AdminMakeDto {
    id: string;
    slug: string;
    name: string;
    isActive: boolean;
}
export declare class AdminModelDto {
    id: string;
    makeId: string;
    categoryId: string | null;
    slug: string;
    name: string;
    isActive: boolean;
}
export declare class AdminBodyTypeDto {
    id: string;
    categoryId: string | null;
    slug: string;
    name: string;
    sortOrder: number;
    isActive: boolean;
}
export declare class AdminAttributeOptionDto {
    id: string;
    attributeId: string;
    value: string;
    label: string;
    sortOrder: number;
}
export declare class AdminAttributeDto {
    id: string;
    key: string;
    label: string;
    dataType: AttributeDataType;
    unit: string | null;
    categoryId: string | null;
    isFilterable: boolean;
    sortOrder: number;
    isActive: boolean;
    options: AdminAttributeOptionDto[];
}
export declare class AdminTypeListQueryDto {
    categoryId?: string;
}
export declare class AdminModelListQueryDto {
    makeId?: string;
}
export declare class AdminBodyTypeListQueryDto {
    categoryId?: string;
}
export declare class AdminAttributeListQueryDto {
    categoryId?: string;
}
export declare class AdminCategoryListDto {
    items: AdminCategoryDto[];
}
export declare class AdminTypeListDto {
    items: AdminTypeDto[];
}
export declare class AdminMakeListDto {
    items: AdminMakeDto[];
}
export declare class AdminModelListDto {
    items: AdminModelDto[];
}
export declare class AdminBodyTypeListDto {
    items: AdminBodyTypeDto[];
}
export declare class AdminAttributeListDto {
    items: AdminAttributeDto[];
}
