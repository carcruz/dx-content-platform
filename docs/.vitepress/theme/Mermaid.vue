<script setup lang="ts">
// Renders one mermaid diagram on the client. The library is imported on demand, so
// pages without diagrams never download it, and is re-rendered when the colour
// scheme changes.
import { useData } from 'vitepress';
import { onMounted, ref, watch } from 'vue';

const props = defineProps<{ code: string }>();
const { isDark } = useData();
const svg = ref('');
const failed = ref(false);
let seq = 0;

async function render(): Promise<void> {
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: isDark.value ? 'dark' : 'neutral',
    // A system font is measured correctly before web fonts load, so labels are not clipped.
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
  });
  const id = `mermaid-${Math.random().toString(36).slice(2)}-${seq++}`;
  try {
    svg.value = (await mermaid.render(id, decodeURIComponent(props.code))).svg;
    failed.value = false;
  } catch {
    failed.value = true;
  }
}

onMounted(render);
watch(isDark, render);
</script>

<template>
  <div class="mermaid-diagram">
    <div v-if="svg" v-html="svg" />
    <pre v-else-if="failed"><code>{{ decodeURIComponent(code) }}</code></pre>
    <div v-else class="mermaid-placeholder" aria-hidden="true" />
  </div>
</template>
