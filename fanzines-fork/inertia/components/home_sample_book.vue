<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import HouseZinePage, { type HousePageNumber } from '~/components/house_zine_page.vue'

const props = defineProps<{ page: HousePageNumber; compact: boolean }>()

// Each leaf has a front and a back. The two covers sit alone at either end.
const leaves = [
  [1, 2],
  [3, 4],
  [5, 6],
  [7, 8],
] as const
const spread = computed(() => Math.floor(props.page / 2))
const backwards = ref(false)
const turningLeaf = computed(() => (backwards.value ? spread.value : spread.value - 1))

watch(
  () => props.page,
  (page, previous) => {
    backwards.value = page < previous
  }
)
</script>

<template>
  <div class="book-space">
    <div v-if="compact" class="single">
      <Transition :name="backwards ? 'back' : 'forward'">
        <HouseZinePage :key="page" :page-number="page" size="reader" />
      </Transition>
    </div>

    <div v-else class="book" :class="{ front: page === 1, back: page === 8 }">
      <div
        v-for="([front, back], i) in leaves"
        :key="front"
        class="leaf"
        :class="{ turned: i < spread }"
        :style="{
          zIndex: i === turningLeaf ? leaves.length + 1 : i < spread ? i + 1 : leaves.length - i,
        }"
      >
        <div class="face" :aria-hidden="i !== spread">
          <HouseZinePage :page-number="front" size="reader" />
        </div>
        <div class="face reverse" :aria-hidden="i + 1 !== spread">
          <HouseZinePage :page-number="back" size="reader" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.book-space {
  container-type: size;
  display: grid;
  place-items: center;
  min-height: 0;
  perspective: 1300px;
}
.single,
.book {
  position: relative;
  cursor: pointer;
  user-select: none;
  perspective: 1700px;
}
.single {
  width: min(100cqw, 70cqh);
  aspect-ratio: 74.25/105;
  box-shadow:
    2px 3px #e1ded4,
    3px 4px #a29c8f,
    0 13px 28px #06191388;
}
.single > :deep(.hz-page) {
  position: absolute;
  inset: 0;
  transform-origin: left;
}
.forward-leave-active,
.back-enter-active {
  z-index: 1;
  transition:
    transform 0.34s ease-in-out,
    filter 0.34s;
}
.forward-leave-to,
.back-enter-from {
  transform: rotateY(-90deg);
  filter: brightness(0.65);
}
.book {
  width: min(97cqw, 134cqh);
  aspect-ratio: 148.5/105;
  transition: transform 0.5s ease-in-out;
}
.book.front {
  transform: translateX(-25%);
}
.book.back {
  transform: translateX(25%);
}
.leaf {
  position: absolute;
  inset: 0 0 0 50%;
  transform-origin: left;
  transition: transform 0.5s ease-in-out;
}
.turned {
  transform: rotateY(-180deg);
}
.face {
  position: absolute;
  inset: 0;
  box-shadow:
    1px 2px #eae8dc,
    0 6px 10px #081a1333,
    0 11px 20px #06191333;
  /* Swap faces edge-on. WebKit can show mirrored text with backface-visibility. */
  transition: opacity 0s linear 0.25s;
}
.face::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, #140a022e, transparent 9%);
}
.reverse {
  transform: scaleX(-1);
}
.reverse::after {
  transform: scaleX(-1);
}
.reverse,
.turned .face:first-child {
  opacity: 0;
}
.turned .reverse {
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  .face,
  .leaf,
  .book,
  .forward-leave-active,
  .back-enter-active {
    transition: none;
  }
}
</style>
