import { HttpContext } from '@adonisjs/core/http'
import { BaseSerializer } from '@adonisjs/core/transformers'
import { type LucidPaginatorMetaData } from '@adonisjs/core/types/transformers'

class ApiSerializer extends BaseSerializer<{
  Wrap: 'data'
  PaginationMetaData: LucidPaginatorMetaData
}> {
  wrap: 'data' = 'data'

  definePaginationMetaData(metaData: unknown): LucidPaginatorMetaData {
    if (!this.isLucidPaginatorMetaData(metaData)) {
      throw new Error(
        'Invalid pagination metadata. Expected metadata to contain Lucid pagination keys'
      )
    }

    return metaData
  }
}

const serializer = new ApiSerializer()
const serialize = function (
  this: HttpContext,
  ...[data, resolver]: Parameters<ApiSerializer['serialize']>
) {
  return serializer.serialize(data, resolver ?? this.containerResolver)
} as ApiSerializer['serialize']

HttpContext.instanceProperty('serialize', serialize)

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    serialize: typeof serialize
  }
}
