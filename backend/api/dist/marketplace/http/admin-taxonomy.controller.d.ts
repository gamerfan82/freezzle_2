import { TaxonomyService } from '../taxonomy/taxonomy.service';
import { AdminAttributeListDto, AdminAttributeListQueryDto, AdminBodyTypeListDto, AdminBodyTypeListQueryDto, AdminCategoryListDto, AdminMakeListDto, AdminModelListDto, AdminModelListQueryDto, AdminTypeListDto, AdminTypeListQueryDto, AttributeCreateDto, AttributeOptionCreateDto, AttributeOptionParamDto, AttributeOptionUpdateDto, AttributeUpdateDto, BodyTypeCreateDto, BodyTypeUpdateDto, CategoryCreateDto, CategoryUpdateDto, MakeCreateDto, MakeUpdateDto, ModelCreateDto, ModelUpdateDto, TaxonomyIdParamDto, TypeCreateDto, TypeUpdateDto } from './dto/admin-taxonomy.dto';
export declare class AdminTaxonomyController {
    private readonly taxonomy;
    constructor(taxonomy: TaxonomyService);
    listCategories(): Promise<AdminCategoryListDto>;
    createCategory(dto: CategoryCreateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
    }>;
    updateCategory(params: TaxonomyIdParamDto, dto: CategoryUpdateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
    }>;
    listTypes(query: AdminTypeListQueryDto): Promise<AdminTypeListDto>;
    createType(dto: TypeCreateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string;
    }>;
    updateType(params: TaxonomyIdParamDto, dto: TypeUpdateDto): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string;
    }>;
    listMakes(): Promise<AdminMakeListDto>;
    createMake(dto: MakeCreateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }>;
    updateMake(params: TaxonomyIdParamDto, dto: MakeUpdateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }>;
    listModels(query: AdminModelListQueryDto): Promise<AdminModelListDto>;
    createModel(dto: ModelCreateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        categoryId: string | null;
        makeId: string;
    }>;
    updateModel(params: TaxonomyIdParamDto, dto: ModelUpdateDto): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        slug: string;
        isActive: boolean;
        categoryId: string | null;
        makeId: string;
    }>;
    listBodyTypes(query: AdminBodyTypeListQueryDto): Promise<AdminBodyTypeListDto>;
    createBodyType(dto: BodyTypeCreateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string | null;
    }>;
    updateBodyType(params: TaxonomyIdParamDto, dto: BodyTypeUpdateDto): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string | null;
    }>;
    listAttributes(query: AdminAttributeListQueryDto): Promise<AdminAttributeListDto>;
    createAttribute(dto: AttributeCreateDto): Promise<{
        id: string;
        isActive: boolean;
        key: string;
        sortOrder: number;
        categoryId: string | null;
        label: string;
        dataType: import(".prisma/client").$Enums.AttributeDataType;
        unit: string | null;
        isFilterable: boolean;
        options: {
            value: string;
            id: string;
            sortOrder: number;
            label: string;
            attributeId: string;
        }[];
    }>;
    updateAttribute(params: TaxonomyIdParamDto, dto: AttributeUpdateDto): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isActive: boolean;
        key: string;
        sortOrder: number;
        categoryId: string | null;
        label: string;
        dataType: import(".prisma/client").$Enums.AttributeDataType;
        unit: string | null;
        isFilterable: boolean;
    }>;
    createAttributeOption(params: TaxonomyIdParamDto, dto: AttributeOptionCreateDto): Promise<{
        value: string;
        id: string;
        sortOrder: number;
        label: string;
        attributeId: string;
    }>;
    updateAttributeOption(params: AttributeOptionParamDto, dto: AttributeOptionUpdateDto): Promise<{
        value: string;
        id: string;
        sortOrder: number;
        label: string;
        attributeId: string;
    }>;
}
