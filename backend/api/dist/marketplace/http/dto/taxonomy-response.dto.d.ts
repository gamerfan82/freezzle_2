import { AttributeDataType } from '@prisma/client';
export declare class TaxonomyCategoryDto {
    id: string;
    slug: string;
    name: string;
    sortOrder: number;
}
export declare class TaxonomyTypeDto {
    id: string;
    slug: string;
    name: string;
    sortOrder: number;
}
export declare class TaxonomyMakeDto {
    id: string;
    slug: string;
    name: string;
}
export declare class TaxonomyModelDto {
    id: string;
    slug: string;
    name: string;
    categoryId: string | null;
}
export declare class TaxonomyBodyTypeDto {
    id: string;
    slug: string;
    name: string;
    sortOrder: number;
}
export declare class TaxonomyAttributeOptionDto {
    value: string;
    label: string;
    sortOrder: number;
}
export declare class TaxonomyAttributeDto {
    id: string;
    key: string;
    label: string;
    dataType: AttributeDataType;
    unit: string | null;
    isFilterable: boolean;
    sortOrder: number;
    options: TaxonomyAttributeOptionDto[];
}
export declare class TaxonomyCategoryListDto {
    items: TaxonomyCategoryDto[];
}
export declare class TaxonomyTypeListDto {
    items: TaxonomyTypeDto[];
}
export declare class TaxonomyMakeListDto {
    items: TaxonomyMakeDto[];
}
export declare class TaxonomyModelListDto {
    items: TaxonomyModelDto[];
}
export declare class TaxonomyBodyTypeListDto {
    items: TaxonomyBodyTypeDto[];
}
export declare class TaxonomyAttributeListDto {
    items: TaxonomyAttributeDto[];
}
