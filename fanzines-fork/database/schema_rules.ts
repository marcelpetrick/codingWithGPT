import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

export default {
  tables: {
    roles: {
      columns: {
        permissions: {
          tsType: 'string[]',
          decorators: [{ name: '@column' }],
        },
      },
    },
    zines: {
      columns: {
        document: {
          tsType: 'ZineDocument',
          imports: [{ source: '../types/fanzine.js', namedImports: ['type ZineDocument'] }],
          decorators: [{ name: '@column' }],
        },
        schema_version: {
          tsType: 'number',
          decorators: [{ name: '@column' }],
        },
        filled_page_count: {
          tsType: 'number',
          decorators: [{ name: '@column' }],
        },
      },
    },
    zine_publications: {
      columns: {
        document: {
          tsType: 'ZineDocumentV1',
          imports: [{ source: '../types/fanzine.js', namedImports: ['type ZineDocumentV1'] }],
          decorators: [{ name: '@column' }],
        },
        status: {
          tsType: 'ZinePublicationStatus',
          imports: [
            {
              source: '#values/zine_publication_status',
              namedImports: ['type ZinePublicationStatus'],
            },
          ],
          decorators: [{ name: '@column' }],
        },
        visibility: {
          tsType: 'ZineVisibility',
          imports: [{ source: '#values/zine_visibility', namedImports: ['type ZineVisibility'] }],
          decorators: [{ name: '@column' }],
        },
      },
    },
    user_entitlements: {
      columns: {
        plan: {
          tsType: 'UserPlan',
          imports: [{ source: '#values/user_plan', namedImports: ['type UserPlan'] }],
          decorators: [{ name: '@column' }],
        },
        billing_kind: {
          tsType: 'BillingKind',
          imports: [{ source: '#values/billing_kind', namedImports: ['type BillingKind'] }],
          decorators: [{ name: '@column' }],
        },
        status: {
          tsType: 'EntitlementStatus',
          imports: [
            {
              source: '#values/entitlement_status',
              namedImports: ['type EntitlementStatus'],
            },
          ],
          decorators: [{ name: '@column' }],
        },
      },
    },
  },
} satisfies SchemaRules
