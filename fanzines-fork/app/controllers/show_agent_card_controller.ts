import type { HttpContext } from '@adonisjs/core/http'
import env from '#start/env'

const AGENT_SKILLS = [
  {
    id: 'design-a4-zine',
    name: 'Design 8-Page A4 Zine',
    description:
      'Create and edit an 8-page single-sheet A4 zine in the browser with custom layouts, typography, images, and 9 starter templates.',
    tags: ['zine', 'fanzine', 'editor', 'a4', 'design', 'templates'],
    examples: ['Open the 8-page A4 zine editor', 'Start a zine from a starter template'],
    inputModes: ['text/plain', 'image/png', 'image/jpeg', 'image/webp'],
    outputModes: ['application/pdf', 'application/vnd.fanzines+zip'],
  },
  {
    id: 'export-print-a4-pdf',
    name: 'Export Print-Ready A4 PDF',
    description:
      'Export an 8-page zine as an imposed 4x2 A4 PDF with the top row rotated 180 degrees, optional cut and fold guides, and 5 mm safe margins for single-sheet folding.',
    tags: ['pdf', 'print', 'imposition', 'a4', 'folding'],
    examples: ['Export a printable A4 zine PDF with cut and fold guides'],
    inputModes: ['application/vnd.fanzines+zip', 'application/json'],
    outputModes: ['application/pdf'],
  },
  {
    id: 'export-digital-and-social',
    name: 'Export Digital PDF & Social Carousel',
    description:
      'Export a zine as an upright digital reading PDF (8 single pages or 5 facing spreads) or a ZIP archive of 5 PNG social carousel slides in 4:5, 1:1, or 9:16 ratios.',
    tags: ['pdf', 'digital', 'carousel', 'social', 'png', 'zip'],
    examples: [
      'Export a zine as a 4:5 social media carousel',
      'Export upright digital reading spreads as PDF',
    ],
    inputModes: ['application/vnd.fanzines+zip', 'application/json'],
    outputModes: ['application/pdf', 'application/zip'],
  },
  {
    id: 'publish-shareable-zine',
    name: 'Publish Shareable Digital Zine',
    description:
      'Save zine drafts to the cloud and publish unlisted interactive web reader links (/z/:publicId) where readers can flip pages, print the A4 PDF, and optionally remix the .fanzine file.',
    tags: ['publish', 'reader', 'share', 'cloud', 'remix'],
    examples: ['Read a published digital zine at /z/:publicId', 'Save a zine draft to the cloud'],
    inputModes: ['application/json'],
    outputModes: ['text/html', 'application/pdf'],
  },
]

export default class ShowAgentCardController {
  handle({ response }: HttpContext) {
    const baseUrl = env.get('APP_URL').replace(/\/+$/, '')
    response.header('Cache-Control', 'public, max-age=3600')
    response.header('Access-Control-Allow-Origin', '*')

    return {
      name: 'Fanzines',
      version: '1.0.0',
      description:
        'Free browser-based 8-page A4 zine editor with print-ready PDF imposition, digital reading PDF, social carousel export, portable .fanzine files, optional cloud drafts, and shareable reader links.',
      provider: { organization: 'Fanzines', url: baseUrl },
      documentationUrl: `${baseUrl}/llms.txt`,
      iconUrl: `${baseUrl}/icons/icon-512.png`,
      supportedInterfaces: [{ url: baseUrl, protocolBinding: 'HTTP+JSON', protocolVersion: '1.0' }],
      capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
      defaultInputModes: ['text/plain', 'application/json'],
      defaultOutputModes: ['application/json', 'text/html', 'application/pdf'],
      skills: AGENT_SKILLS,
    }
  }
}
