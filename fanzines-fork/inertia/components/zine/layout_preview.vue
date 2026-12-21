<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, type CSSProperties } from 'vue'
import type {
  FillableShapeElement,
  ImageFilter,
  PageTexture,
  PatternElement,
  TextElement,
  ZineElementDraft,
} from '~/types/zine'
import { resolveRisographColor } from '~/utils/image_filters'
import { getPageTextureDataUrl } from '~/utils/page_background'
import { PAGE_H, PAGE_W } from '~/utils/zine_layout'
import { getFontCssStack } from '~/utils/zine_fonts'
import { getLineDash, getPatternGeometry, hasPaint } from '~/utils/zine_shapes'

// The miniature of a page layout on its card: an SVG of the very elements the layout
// adds, in page units, so it stays sharp at any size and matches what lands on the page.
const props = withDefaults(
  defineProps<{
    elements: ZineElementDraft[]
    backgroundColor?: string
    texture?: PageTexture
    deferImages?: boolean
  }>(),
  {
    backgroundColor: '#fff',
    texture: 'none',
    deferImages: false,
  }
)

const svgIdPrefix = useId()
const svgRef = ref<SVGSVGElement | null>(null)
const isMounted = ref(false)
const isImageVisible = ref(false)
let visibilityObserver: IntersectionObserver | null = null

const shouldLoadImages = computed(() => !props.deferImages || isImageVisible.value)

onMounted(() => {
  isMounted.value = true

  if (!props.deferImages) {
    return
  }

  if (typeof IntersectionObserver === 'undefined' || !svgRef.value) {
    isImageVisible.value = true
    return
  }

  visibilityObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) {
        return
      }
      isImageVisible.value = true
      visibilityObserver?.disconnect()
      visibilityObserver = null
    },
    { rootMargin: '100px 0px' }
  )
  visibilityObserver.observe(svgRef.value)
})

onBeforeUnmount(() => {
  visibilityObserver?.disconnect()
  visibilityObserver = null
})

const texturePatternId = `${svgIdPrefix}-texture`
const textureUrl = computed(() =>
  isMounted.value && props.texture !== 'none' ? getPageTextureDataUrl(props.texture) : null
)

// At card size a 0.3 mm rule is a third of a pixel; strokes are drawn no thinner than
// about 0.8 mm so the miniature still shows where they are.
const MIN_PREVIEW_STROKE = 11

function stroke(width: number) {
  return Math.max(width, MIN_PREVIEW_STROKE)
}

function paint(value: string) {
  return hasPaint(value) ? value : 'none'
}

function placement(element: ZineElementDraft) {
  return `translate(${element.x} ${element.y}) rotate(${element.rotation})`
}

function isImageFilledShape(element: ZineElementDraft): element is Omit<
  FillableShapeElement,
  'id' | 'pageId'
> & {
  fillImage: NonNullable<FillableShapeElement['fillImage']>
} {
  return (element.type === 'rect' || element.type === 'circle') && Boolean(element.fillImage?.src)
}

function hasActiveFilter(filter?: ImageFilter): filter is Exclude<ImageFilter, 'none'> {
  return Boolean(filter && filter !== 'none')
}

function clipId(index: number) {
  return `${svgIdPrefix}-clip-${index}`
}

function filterId(index: number) {
  return `${svgIdPrefix}-filter-${index}`
}

function risographMatrix(hex?: string) {
  const normalized = resolveRisographColor(hex)
  const r = Number.parseInt(normalized.slice(1, 3), 16) / 255
  const g = Number.parseInt(normalized.slice(3, 5), 16) / 255
  const b = Number.parseInt(normalized.slice(5, 7), 16) / 255
  const dr = 1 - r
  const dg = 1 - g
  const db = 1 - b

  return [
    `${(0.2126 * dr).toFixed(4)} ${(0.7152 * dr).toFixed(4)} ${(0.0722 * dr).toFixed(4)} 0 ${r.toFixed(4)}`,
    `${(0.2126 * dg).toFixed(4)} ${(0.7152 * dg).toFixed(4)} ${(0.0722 * dg).toFixed(4)} 0 ${g.toFixed(4)}`,
    `${(0.2126 * db).toFixed(4)} ${(0.7152 * db).toFixed(4)} ${(0.0722 * db).toFixed(4)} 0 ${b.toFixed(4)}`,
    '0 0 0 1 0',
  ].join(' ')
}

// Lines and dots as one path: a dot is a zero-length segment with a round cap.
function patternPath(element: Omit<PatternElement, 'id' | 'pageId'>) {
  const geometry = getPatternGeometry(element)
  return [
    ...geometry.lines.map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`),
    ...geometry.dots.map(([x, y]) => `M${x} ${y}h0`),
  ].join('')
}

function textStyle(element: Omit<TextElement, 'id' | 'pageId'>): CSSProperties {
  return {
    color: element.fill,
    fontFamily: getFontCssStack(element.fontFamily),
    fontSize: `${element.fontSize}px`,
    fontStyle: element.fontStyle === 'italic' ? 'italic' : 'normal',
    fontWeight: element.fontStyle === 'bold' ? 700 : 400,
    lineHeight: String(element.lineHeight),
    textAlign: element.align,
  }
}
</script>

<template>
  <svg ref="svgRef" class="layout-preview" :viewBox="`0 0 ${PAGE_W} ${PAGE_H}`" aria-hidden="true">
    <defs>
      <pattern
        v-if="textureUrl"
        :id="texturePatternId"
        patternUnits="userSpaceOnUse"
        width="256"
        height="256"
      >
        <image :href="textureUrl" width="256" height="256" />
      </pattern>
      <template v-for="(element, index) in elements" :key="`defs-${index}`">
        <template v-if="isImageFilledShape(element)">
          <clipPath :id="clipId(index)">
            <rect v-if="element.type === 'rect'" :width="element.width" :height="element.height" />
            <ellipse
              v-else
              :cx="element.width / 2"
              :cy="element.height / 2"
              :rx="element.width / 2"
              :ry="element.height / 2"
            />
          </clipPath>
          <filter
            v-if="hasActiveFilter(element.fillImage.filter)"
            :id="filterId(index)"
            color-interpolation-filters="sRGB"
          >
            <feColorMatrix v-if="element.fillImage.filter === 'bw'" type="saturate" values="0" />
            <template
              v-else-if="
                element.fillImage.filter === 'high-contrast' ||
                element.fillImage.filter === 'halftone'
              "
            >
              <feColorMatrix type="saturate" values="0" />
              <feComponentTransfer>
                <feFuncR
                  type="linear"
                  :slope="element.fillImage.filter === 'high-contrast' ? 2.4 : 1.55"
                  :intercept="element.fillImage.filter === 'high-contrast' ? -0.65 : -0.22"
                />
                <feFuncG
                  type="linear"
                  :slope="element.fillImage.filter === 'high-contrast' ? 2.4 : 1.55"
                  :intercept="element.fillImage.filter === 'high-contrast' ? -0.65 : -0.22"
                />
                <feFuncB
                  type="linear"
                  :slope="element.fillImage.filter === 'high-contrast' ? 2.4 : 1.55"
                  :intercept="element.fillImage.filter === 'high-contrast' ? -0.65 : -0.22"
                />
              </feComponentTransfer>
            </template>
            <feColorMatrix
              v-else-if="element.fillImage.filter === 'risograph'"
              type="matrix"
              :values="risographMatrix(element.fillImage.risographColor)"
            />
          </filter>
        </template>
      </template>
    </defs>

    <rect :width="PAGE_W" :height="PAGE_H" :fill="backgroundColor" />
    <rect v-if="textureUrl" :width="PAGE_W" :height="PAGE_H" :fill="`url(#${texturePatternId})`" />
    <g
      v-for="(element, index) in elements"
      :key="index"
      :transform="placement(element)"
      :opacity="element.opacity"
    >
      <template v-if="isImageFilledShape(element)">
        <rect
          v-if="element.type === 'rect'"
          :width="element.width"
          :height="element.height"
          :fill="paint(element.fill)"
        />
        <ellipse
          v-else
          :cx="element.width / 2"
          :cy="element.height / 2"
          :rx="element.width / 2"
          :ry="element.height / 2"
          :fill="paint(element.fill)"
        />
        <image
          v-if="shouldLoadImages"
          :href="element.fillImage.src"
          :width="element.width"
          :height="element.height"
          preserveAspectRatio="xMidYMid slice"
          :clip-path="`url(#${clipId(index)})`"
          :filter="
            hasActiveFilter(element.fillImage.filter) ? `url(#${filterId(index)})` : undefined
          "
        />
        <rect
          v-if="element.type === 'rect' && hasPaint(element.stroke) && element.strokeWidth > 0"
          :width="element.width"
          :height="element.height"
          fill="none"
          :stroke="element.stroke"
          :stroke-width="stroke(element.strokeWidth)"
        />
        <ellipse
          v-else-if="
            element.type === 'circle' && hasPaint(element.stroke) && element.strokeWidth > 0
          "
          :cx="element.width / 2"
          :cy="element.height / 2"
          :rx="element.width / 2"
          :ry="element.height / 2"
          fill="none"
          :stroke="element.stroke"
          :stroke-width="stroke(element.strokeWidth)"
        />
      </template>
      <rect
        v-else-if="element.type === 'rect'"
        :width="element.width"
        :height="element.height"
        :fill="paint(element.fill)"
        :stroke="paint(element.stroke)"
        :stroke-width="stroke(element.strokeWidth)"
      />
      <ellipse
        v-else-if="element.type === 'circle'"
        :cx="element.width / 2"
        :cy="element.height / 2"
        :rx="element.width / 2"
        :ry="element.height / 2"
        :fill="paint(element.fill)"
        :stroke="paint(element.stroke)"
        :stroke-width="stroke(element.strokeWidth)"
      />
      <line
        v-else-if="element.type === 'line'"
        :x2="element.width"
        :stroke="element.stroke"
        :stroke-width="stroke(element.strokeWidth)"
        :stroke-dasharray="getLineDash(element)?.join(' ')"
        :stroke-linecap="element.dash === 'dotted' ? 'round' : 'butt'"
      />
      <path
        v-else-if="element.type === 'pattern'"
        :d="patternPath(element)"
        fill="none"
        :stroke="element.stroke"
        :stroke-width="stroke(element.strokeWidth)"
        :stroke-linecap="element.pattern === 'dot-grid' ? 'round' : 'butt'"
      />
      <foreignObject
        v-else-if="element.type === 'text'"
        class="layout-preview-text-box"
        :width="element.width"
        :height="element.height"
      >
        <p class="layout-preview-text" :style="textStyle(element)">{{ element.text }}</p>
      </foreignObject>
    </g>
  </svg>
</template>
