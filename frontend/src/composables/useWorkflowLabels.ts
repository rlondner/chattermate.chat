/*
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
*/

import { i18n } from '@/i18n'

/**
 * Display names for workflow node types. Stored type ids ('landingPage', 'humanTransfer', ...)
 * never change; only what the admin reads is translated. An unknown id shows as stored,
 * never as a raw message key.
 *
 * Plain functions over the global composer: reading it inside a template or computed tracks
 * the active locale, so a live language switch re-renders.
 */
const lookup = (key: string, fallback: string): string => {
  const { t, te } = i18n.global
  return te(key) ? t(key) : fallback
}

/** Short name used in headings and messages ("Landing Page"). */
export const nodeTypeName = (type: string): string => lookup(`workflow.typeName.${type}`, type)

/** Palette label shown in the node list. */
export const nodeTypeLabel = (type: string, fallback: string = type): string =>
  lookup(`workflow.nodeTypes.${type}.label`, fallback)

/** Palette description shown under the label. */
export const nodeTypeDescription = (type: string, fallback = ''): string =>
  lookup(`workflow.nodeTypes.${type}.description`, fallback)
