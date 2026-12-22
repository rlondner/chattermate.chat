<!--
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
-->

<script setup lang="ts" name="LocaleSwitcher">
import { useI18n } from 'vue-i18n'
import { useLocale } from '@/composables/useLocale'
import type { Locale } from '@/i18n/locale'

const { t } = useI18n()
const { locale, choose } = useLocale()

// Language names are shown in their own language on purpose: not translated.
const options: { value: Locale; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'fr', label: 'Français' },
]

const onKeydown = (event: KeyboardEvent, index: number) => {
  const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
    : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  event.preventDefault()
  const next = options[(index + step + options.length) % options.length]
  void choose(next.value)
  const group = (event.currentTarget as HTMLElement).parentElement
  group?.querySelectorAll<HTMLElement>('[role="radio"]')[options.indexOf(next)]?.focus()
}
</script>

<template>
  <div class="locale-switcher" role="radiogroup" :aria-label="t('common.language')">
    <button
      v-for="(option, index) in options"
      :key="option.value"
      type="button"
      class="locale-option"
      role="radio"
      :lang="option.value"
      :aria-checked="locale === option.value"
      :tabindex="locale === option.value ? 0 : -1"
      @click="choose(option.value)"
      @keydown="onKeydown($event, index)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.locale-switcher {
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border-radius: var(--radius-input);
  background: var(--o06);
}
.locale-option {
  height: 26px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text2);
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: var(--font-weight-medium);
  cursor: pointer;
}
.locale-option:hover { color: var(--text); }
.locale-option[aria-checked='true'] {
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow-md);
}
.locale-option:focus-visible { outline: none; box-shadow: var(--ring-focus); }
</style>
