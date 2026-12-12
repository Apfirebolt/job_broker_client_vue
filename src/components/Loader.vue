<script setup lang="ts">
interface Props {
  variant?: 'inline' | 'block' | 'overlay';
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  sublabel?: string;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'block',
  size: 'md',
  label: '',
  sublabel: '',
});

const sizeClasses: Record<NonNullable<Props['size']>, string> = {
  sm: 'h-4 w-4 border-2',
  md: 'h-8 w-8 border-[3px]',
  lg: 'h-11 w-11 border-[3px]',
};
</script>

<template>
  <!-- Full-Screen Overlay Variant -->
  <div
    v-if="props.variant === 'overlay'"
    role="status"
    aria-live="polite"
    class="fixed inset-0 z-50 bg-ink/35 backdrop-blur-xs flex items-center justify-center p-4"
  >
    <div
      class="bg-surface-card border border-secondary/20 rounded-xl shadow-md px-8 py-6 max-w-xs w-full flex flex-col items-center text-center"
    >
      <div
        :class="sizeClasses[props.size]"
        class="rounded-full border-primary/20 border-t-primary animate-spin"
      />
      <p v-if="props.label" class="font-heading text-sm font-semibold text-ink mt-4">
        {{ props.label }}
      </p>
      <p v-if="props.sublabel" class="font-body text-xs text-ink-muted mt-1">
        {{ props.sublabel }}
      </p>
      <span v-if="!props.label" class="sr-only">Loading...</span>
    </div>
  </div>

  <!-- Block / Section Variant -->
  <div
    v-else-if="props.variant === 'block'"
    role="status"
    aria-live="polite"
    class="w-full py-12 px-4 flex flex-col items-center justify-center text-center"
  >
    <div
      :class="sizeClasses[props.size]"
      class="rounded-full border-primary/20 border-t-primary animate-spin"
    />
    <p v-if="props.label" class="font-heading text-sm font-semibold text-ink mt-3">
      {{ props.label }}
    </p>
    <p v-if="props.sublabel" class="font-body text-xs text-ink-muted mt-1 max-w-sm">
      {{ props.sublabel }}
    </p>
    <span v-if="!props.label" class="sr-only">Loading...</span>
  </div>

  <!-- Inline Variant (Buttons, Badges, Table Cells) -->
  <span
    v-else
    role="status"
    aria-live="polite"
    class="inline-flex items-center gap-2"
  >
    <span
      :class="sizeClasses[props.size]"
      class="inline-block rounded-full border-current/25 border-t-current animate-spin shrink-0"
    />
    <span v-if="props.label" class="font-body text-xs sm:text-sm">
      {{ props.label }}
    </span>
    <span v-else class="sr-only">Loading...</span>
  </span>
</template>