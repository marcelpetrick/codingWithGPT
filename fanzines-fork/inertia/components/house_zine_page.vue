<script setup lang="ts">
import { computed, onMounted, ref, type CSSProperties } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import SheetImpositionDiagram from '~/components/sheet_imposition_diagram.vue'
import { HOUSE_ZINE_IMAGES, HOUSE_ZINE_SIZES, type HousePageSize } from '~/utils/house_zine_images'
import { getPageTextureDataUrl } from '~/utils/page_background'

export type HousePageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

const props = withDefaults(
  defineProps<{
    pageNumber: HousePageNumber
    flipped?: boolean
    size?: HousePageSize
  }>(),
  {
    flipped: false,
    size: 'pliego',
  }
)

const { t } = useI18n()

const imageSizes = computed(() => HOUSE_ZINE_SIZES[props.size])

const grainStyle = ref<CSSProperties>({})

onMounted(() => {
  const url = getPageTextureDataUrl('paper-grain')
  if (!url) return
  grainStyle.value = { backgroundImage: `url("${url}")` }
})
</script>

<template>
  <article
    class="hz-page"
    :class="[
      `is-p${pageNumber}`,
      {
        'is-flipped': flipped,
        'is-orange': pageNumber === 6,
        'is-back': pageNumber === 8,
      },
    ]"
  >
    <span class="hz-grain" :style="grainStyle" aria-hidden="true" />
    <template v-if="pageNumber === 1">
      <div class="hz-photo-wrap">
        <img
          :src="HOUSE_ZINE_IMAGES.cover.src"
          :srcset="HOUSE_ZINE_IMAGES.cover.srcset"
          :sizes="imageSizes.photo"
          :alt="t('home.houseZine.p1PhotoAlt')"
          :width="HOUSE_ZINE_IMAGES.cover.width"
          :height="HOUSE_ZINE_IMAGES.cover.height"
          loading="eager"
          :fetchpriority="size === 'preview' ? 'high' : undefined"
          decoding="async"
        />
      </div>
      <div class="hz-band">
        <p class="hz-title hz-title-cover">{{ t('home.houseZine.p1Title') }}</p>
        <p class="hz-meta">{{ t('home.houseZine.p1Footer') }}</p>
      </div>
    </template>

    <template v-else-if="pageNumber === 2">
      <div class="hz-padded">
        <span class="hz-folio">02</span>
        <p class="hz-title hz-title-lg">{{ t('home.houseZine.p2Title') }}</p>
        <p class="hz-body">{{ t('home.houseZine.p2Body') }}</p>
        <span class="hz-spacer" aria-hidden="true" />
        <span class="hz-meta">{{ t('home.houseZine.p2Spec') }}</span>
      </div>
    </template>

    <template v-else-if="pageNumber === 3">
      <div class="hz-padded">
        <span class="hz-folio">03</span>
        <p class="hz-title hz-title-lg">{{ t('home.houseZine.p3Title') }}</p>
        <p class="hz-body">{{ t('home.houseZine.p3Body') }}</p>
        <span class="hz-spacer" aria-hidden="true" />
        <div class="hz-mini-covers" aria-hidden="true">
          <span class="hz-mini-cover is-accent" />
          <span class="hz-mini-cover is-photo">
            <img
              :src="HOUSE_ZINE_IMAGES.arch.src"
              :srcset="HOUSE_ZINE_IMAGES.arch.srcset"
              :sizes="imageSizes.miniCover"
              alt=""
              :width="HOUSE_ZINE_IMAGES.arch.width"
              :height="HOUSE_ZINE_IMAGES.arch.height"
              loading="lazy"
              decoding="async"
            />
          </span>
          <span class="hz-mini-cover is-mat" />
        </div>
      </div>
    </template>

    <template v-else-if="pageNumber === 4">
      <div class="hz-photo-wrap">
        <img
          :src="HOUSE_ZINE_IMAGES.market.src"
          :srcset="HOUSE_ZINE_IMAGES.market.srcset"
          :sizes="imageSizes.photo"
          :alt="t('home.houseZine.p4PhotoAlt')"
          :width="HOUSE_ZINE_IMAGES.market.width"
          :height="HOUSE_ZINE_IMAGES.market.height"
          loading="lazy"
          decoding="async"
        />
      </div>
      <div class="hz-band">
        <p class="hz-title hz-title-sm">{{ t('home.houseZine.p4Title') }}</p>
        <p class="hz-body">{{ t('home.houseZine.p4Body') }}</p>
      </div>
    </template>

    <template v-else-if="pageNumber === 5">
      <div class="hz-padded">
        <span class="hz-folio">05</span>
        <p class="hz-title hz-title-md">{{ t('home.houseZine.p5Title') }}</p>
        <p class="hz-body">{{ t('home.houseZine.p5Body') }}</p>
        <span class="hz-spacer" aria-hidden="true" />
        <SheetImpositionDiagram aria-hidden />
      </div>
    </template>

    <template v-else-if="pageNumber === 6">
      <div class="hz-padded">
        <span class="hz-folio is-dark">06</span>
        <p class="hz-title hz-title-lg">{{ t('home.houseZine.p6Title') }}</p>
        <span class="hz-spacer" aria-hidden="true" />
        <ol class="hz-steps">
          <li class="hz-step">
            <span class="hz-step-letter">a</span>
            <span class="hz-step-label">{{ t('home.houseZine.p6StepA') }}</span>
          </li>
          <li class="hz-step">
            <span class="hz-step-letter">b</span>
            <span class="hz-step-label">{{ t('home.houseZine.p6StepB') }}</span>
          </li>
          <li class="hz-step">
            <span class="hz-step-letter">c</span>
            <span class="hz-step-label">{{ t('home.houseZine.p6StepC') }}</span>
          </li>
        </ol>
      </div>
    </template>

    <template v-else-if="pageNumber === 7">
      <div class="hz-photo-wrap">
        <img
          :src="HOUSE_ZINE_IMAGES.bar.src"
          :srcset="HOUSE_ZINE_IMAGES.bar.srcset"
          :sizes="imageSizes.photo"
          :alt="t('home.houseZine.p7PhotoAlt')"
          :width="HOUSE_ZINE_IMAGES.bar.width"
          :height="HOUSE_ZINE_IMAGES.bar.height"
          loading="lazy"
          decoding="async"
        />
      </div>
      <div class="hz-band">
        <p class="hz-title hz-title-sm">{{ t('home.houseZine.p7Title') }}</p>
        <p class="hz-body">{{ t('home.houseZine.p7Body') }}</p>
      </div>
    </template>

    <template v-else>
      <div class="hz-padded">
        <span class="hz-folio is-on-dark">08</span>
        <span class="hz-spacer" aria-hidden="true" />
        <p class="hz-title hz-title-xl">{{ t('home.houseZine.p8Title') }}</p>
        <p class="hz-url">fanzines.app</p>
        <p class="hz-body is-on-dark">{{ t('home.houseZine.p8Body') }}</p>
      </div>
    </template>
  </article>
</template>

<style scoped>
.hz-page {
  position: relative;
  container-type: inline-size;
  display: flex;
  width: 100%;
  height: 100%;
  flex-direction: column;
  overflow: hidden;
  background: #f8f6f1;
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
  user-select: none;
}

.hz-grain {
  position: absolute;
  inset: 0;
  z-index: 2;
  background-repeat: repeat;
  background-size: 140px 140px;
  pointer-events: none;
}

.hz-page.is-flipped {
  transform: rotate(180deg);
}

.hz-page.is-orange {
  background: var(--mc-accent);
  color: var(--mc-ink);
}

.hz-page.is-back {
  background: var(--mc-ink);
  color: #f5f6f4;
}

.hz-padded {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  gap: 4.5cqi;
  padding: 7.5cqi;
}

.hz-photo-wrap {
  position: relative;
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
  background: var(--mc-surface);
}

.hz-photo-wrap img {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hz-band {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 2.5cqi;
  padding: 5.8cqi 7.5cqi;
  background: #f8f6f1;
}

.hz-folio {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 3.8cqi;
  line-height: 1.1;
}

.hz-folio.is-dark {
  color: var(--mc-ink);
}

.hz-folio.is-on-dark {
  color: #9ca39f;
}

.hz-title {
  margin: 0;
  font-family: var(--mc-font-display);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.03;
}

.hz-title-cover {
  font-size: 9cqi;
}

.hz-title-sm {
  font-size: 8.4cqi;
}

.hz-title-md {
  font-size: 9.2cqi;
}

.hz-title-lg {
  font-size: 10.4cqi;
}

.hz-title-xl {
  font-size: 12.6cqi;
  color: #f5f6f4;
}

.hz-body {
  margin: 0;
  color: var(--mc-ink);
  font-size: 4.65cqi;
  line-height: 1.42;
}

.hz-body.is-on-dark {
  color: #b4bab6;
}

.hz-meta {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 3.6cqi;
  line-height: 1.2;
}

.hz-url {
  margin: 0;
  color: var(--mc-accent-on-mat);
  font-family: var(--mc-font-mono);
  font-size: 4.6cqi;
  line-height: 1.2;
}

.hz-spacer {
  flex: 1;
  min-height: 2cqi;
}

.hz-mini-covers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3cqi;
}

.hz-mini-cover {
  position: relative;
  display: block;
  aspect-ratio: 74.25 / 105;
  overflow: hidden;
  border-radius: 1px;
}

.hz-mini-cover.is-accent {
  background: var(--mc-accent);
}

.hz-mini-cover.is-mat {
  background: var(--mc-mat);
}

.hz-mini-cover.is-photo img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hz-steps {
  display: flex;
  flex-direction: column;
}

.hz-step {
  display: flex;
  align-items: baseline;
  gap: 3.5cqi;
  padding-block: 2.6cqi;
  border-top: 1px solid rgb(21 23 22 / 35%);
}

.hz-step-letter {
  flex: none;
  font-family: var(--mc-font-mono);
  font-size: 4.1cqi;
  color: var(--mc-ink);
}

.hz-step-label {
  font-size: 5cqi;
  font-weight: 600;
  line-height: 1.25;
  color: var(--mc-ink);
}
</style>
