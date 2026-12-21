import env from '#start/env'
import { defineConfig } from '@adonisjs/mail'
import { CloudflareTransport } from '@adonisjs/mail/transports/cloudflare'
import { JSONTransport } from '@adonisjs/mail/transports/json'

const mailConfig = defineConfig({
  default: env.get('MAIL_MAILER', 'json'),
  from: {
    address: env.get('MAIL_FROM_ADDRESS', 'notifications@fanzines.app'),
    name: env.get('MAIL_FROM_NAME', 'Fanzines'),
  },
  replyTo: env.get('MAIL_REPLY_TO_ADDRESS', 'info@fanzines.app'),
  mailers: {
    json: () => new JSONTransport(),
    cloudflare: () =>
      new CloudflareTransport({
        baseUrl: 'https://api.cloudflare.com/client/v4',
        accountId: env.get('CLOUDFLARE_ACCOUNT_ID', ''),
        key: env.get('CLOUDFLARE_EMAIL_API_TOKEN')?.release() ?? '',
      }),
  },
})

export default mailConfig

declare module '@adonisjs/mail/types' {
  export interface MailersList extends InferMailers<typeof mailConfig> {}
}
