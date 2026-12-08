import { TaxonomyService } from '../taxonomy/taxonomy.service';
import { TaxonomyAttributeListDto, TaxonomyBodyTypeListDto, TaxonomyCategoryListDto, TaxonomyMakeListDto, TaxonomyModelListDto, TaxonomyTypeListDto } from './dto/taxonomy-response.dto';
import { CategoryScopeQueryDto, MakeScopeQueryDto, OptionalCategoryScopeQueryDto } from './dto/taxonomy-query.dto';
export declare class TaxonomyController {
    private readonly taxonomy;
    constructor(taxonomy: TaxonomyService);
    categories(): Promise<TaxonomyCategoryListDto>;
    types(query: CategoryScopeQueryDto): Promise<TaxonomyTypeListDto>;
    makes(): Promise<TaxonomyMakeListDto>;
    models(query: MakeScopeQueryDto): Promise<TaxonomyModelListDto>;
    bodyTypes(query: CategoryScopeQueryDto): Promise<TaxonomyBodyTypeListDto>;
    attributes(query: OptionalCategoryScopeQueryDto): Promise<TaxonomyAttributeListDto>;
}
