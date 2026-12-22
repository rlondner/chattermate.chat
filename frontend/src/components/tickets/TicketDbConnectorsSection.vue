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

<script setup lang="ts">
import { apiErrorMessage } from '@/i18n/apiErrors'
import { computed, onMounted, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import { useI18n } from 'vue-i18n'
import { dbConnectorService } from '@/services/tickets'
import type { DbConnector, DbConnectorTable } from '@/types/ticket'

const { t } = useI18n()
const connectors = ref<DbConnector[]>([])
const isLoading = ref(true)
const loadError = ref<string | null>(null)

const showForm = ref(false)
// When set, the picker edits this saved connector instead of the draft form.
const editingConnector = ref<DbConnector | null>(null)

const form = reactive({
  name: '',
  engine: 'postgresql' as 'postgresql' | 'mysql',
  host: '',
  port: 5432,
  database: '',
  username: '',
  password: '',
  max_rows: 100,
  // SSH tunnel — production databases are usually behind a bastion.
  ssh_enabled: false,
  ssh_host: '',
  ssh_port: 22,
  ssh_username: '',
  ssh_auth: 'key' as 'key' | 'password',
  ssh_password: '',
  ssh_private_key: '',
  ssh_private_key_passphrase: '',
})

// Only the tunnel fields the API accepts, with the chosen auth method.
function sshPayload() {
  if (!form.ssh_enabled) return { ssh_enabled: false }
  const base = {
    ssh_enabled: true,
    ssh_host: form.ssh_host.trim(),
    ssh_port: form.ssh_port,
    ssh_username: form.ssh_username.trim(),
  }
  return form.ssh_auth === 'password'
    ? { ...base, ssh_password: form.ssh_password || undefined }
    : {
        ...base,
        ssh_private_key: form.ssh_private_key || undefined,
        ssh_private_key_passphrase: form.ssh_private_key_passphrase || undefined,
      }
}

const isDiscovering = ref(false)
const discoveredTables = ref<DbConnectorTable[] | null>(null)
const discoverError = ref<string | null>(null)
const selectedTables = ref<Set<string>>(new Set())
const maskedColumns = ref<Set<string>>(new Set())
// { "schema.table": "customer_column" } — a scoped table only ever returns the
// ticket customer's own rows. Absent = readable in full.
const rowScope = ref<Record<string, string>>({})
const rowScopeKey = ref<'email' | 'phone'>('email')
const expandedTable = ref<string | null>(null)
const isSaving = ref(false)

const scopedTableCount = computed(() => Object.keys(rowScope.value).length)

function setRowScope(table: DbConnectorTable, column: string) {
  const next = { ...rowScope.value }
  if (column) next[tableKey(table)] = column
  else delete next[tableKey(table)]
  rowScope.value = next
}

const tablesBySchema = computed(() => {
  const groups: Record<string, DbConnectorTable[]> = {}
  for (const table of discoveredTables.value || []) {
    ;(groups[table.schema] ||= []).push(table)
  }
  return groups
})

function tableKey(table: DbConnectorTable): string {
  return `${table.schema}.${table.table}`.toLowerCase()
}

function resetPicker() {
  discoveredTables.value = null
  discoverError.value = null
  selectedTables.value = new Set()
  maskedColumns.value = new Set()
  rowScope.value = {}
  rowScopeKey.value = 'email'
  expandedTable.value = null
}

function openCreateForm() {
  editingConnector.value = null
  Object.assign(form, {
    name: '', engine: 'postgresql', host: '', port: 5432,
    database: '', username: '', password: '', max_rows: 100,
    ssh_enabled: false, ssh_host: '', ssh_port: 22, ssh_username: '',
    ssh_auth: 'key', ssh_password: '', ssh_private_key: '', ssh_private_key_passphrase: '',
  })
  resetPicker()
  showForm.value = true
}

async function fetchConnectors() {
  isLoading.value = true
  try {
    connectors.value = await dbConnectorService.list()
    loadError.value = null
  } catch (err: any) {
    loadError.value = apiErrorMessage(err, 'errors.fallback.loadDbConnectors')
  } finally {
    isLoading.value = false
  }
}

async function discover() {
  isDiscovering.value = true
  discoverError.value = null
  try {
    const result = editingConnector.value
      ? await dbConnectorService.test(editingConnector.value.id)
      : await dbConnectorService.discover({
          name: form.name, engine: form.engine, host: form.host, port: form.port,
          database: form.database, username: form.username, password: form.password,
          ...sshPayload(),
        })
    if (!result.ok) {
      discoverError.value = result.error || t('errors.fallback.connectionFailed')
      discoveredTables.value = null
    } else {
      discoveredTables.value = result.tables
      toast.success(t('tickets.db.connectedDiscovered', { count: result.tables.length }, result.tables.length))
    }
  } catch (err: any) {
    discoverError.value = apiErrorMessage(err, 'errors.fallback.connectionFailed')
  } finally {
    isDiscovering.value = false
  }
}

function toggleTable(table: DbConnectorTable, checked: boolean) {
  const next = new Set(selectedTables.value)
  if (checked) {
    next.add(tableKey(table))
  } else {
    next.delete(tableKey(table))
    // Don't leave a scope rule behind on a table that is no longer allowed —
    // re-adding it later would silently restore a filter nobody chose.
    setRowScope(table, '')
  }
  selectedTables.value = next
}

function toggleMask(columnName: string, masked: boolean) {
  const next = new Set(maskedColumns.value)
  if (masked) next.add(columnName.toLowerCase())
  else next.delete(columnName.toLowerCase())
  maskedColumns.value = next
}

async function saveConnector() {
  if (!selectedTables.value.size) {
    toast.error(t('tickets.db.selectTable'))
    return
  }
  isSaving.value = true
  try {
    const policy = {
      allowed_tables: [...selectedTables.value],
      masked_columns: [...maskedColumns.value],
      row_scope: rowScope.value,
      row_scope_key: rowScopeKey.value,
      max_rows: form.max_rows,
    }
    if (editingConnector.value) {
      await dbConnectorService.update(editingConnector.value.id, policy)
      toast.success(t('tickets.db.updated'))
    } else {
      await dbConnectorService.create({
        name: form.name, engine: form.engine, host: form.host, port: form.port,
        database: form.database, username: form.username, password: form.password,
        enabled: true, ...sshPayload(), ...policy,
      })
      toast.success(t('tickets.db.created'))
    }
    showForm.value = false
    editingConnector.value = null
    resetPicker()
    await fetchConnectors()
  } catch (err: any) {
    toast.error(apiErrorMessage(err, 'errors.fallback.saveConnector'))
  } finally {
    isSaving.value = false
  }
}

async function editTables(connector: DbConnector) {
  editingConnector.value = connector
  form.max_rows = connector.max_rows
  resetPicker()
  selectedTables.value = new Set((connector.allowed_tables || []).map((t) => t.toLowerCase()))
  maskedColumns.value = new Set((connector.masked_columns || []).map((c) => c.toLowerCase()))
  rowScope.value = { ...(connector.row_scope || {}) }
  rowScopeKey.value = connector.row_scope_key || 'email'
  showForm.value = true
  await discover()
}

async function toggleEnabled(connector: DbConnector, enabled: boolean) {
  try {
    await dbConnectorService.update(connector.id, { enabled })
    await fetchConnectors()
  } catch (err: any) {
    toast.error(apiErrorMessage(err, 'errors.fallback.updateConnector'))
  }
}

async function removeConnector(connector: DbConnector) {
  if (!confirm(t('tickets.db.deleteConfirm', { name: connector.name }))) return
  try {
    await dbConnectorService.remove(connector.id)
    await fetchConnectors()
    toast.success(t('tickets.db.deleted'))
  } catch (err: any) {
    toast.error(apiErrorMessage(err, 'errors.fallback.deleteConnector'))
  }
}

onMounted(fetchConnectors)
</script>

<template>
  <div class="db-connectors">
    <div v-if="isLoading" class="state-note">{{ $t('common.loading') }}…</div>
    <div v-else-if="loadError" class="state-note">{{ loadError }}</div>

    <template v-else>
      <div v-if="connectors.length" class="connector-list">
        <div v-for="connector in connectors" :key="connector.id" class="connector-card">
          <div class="connector-main">
            <div class="connector-name">
              {{ connector.name }}
              <span class="engine-tag mono">{{ connector.engine }}</span>
              <span
                v-if="connector.last_test_ok != null"
                class="test-tag mono"
                :class="{ ok: connector.last_test_ok }"
              >
                {{ connector.last_test_ok ? $t('tickets.db.connected') : $t('tickets.db.connectionFailed') }}
              </span>
            </div>
            <div class="connector-sub mono">
              {{ connector.username }}@{{ connector.host }}:{{ connector.port }}/{{ connector.database }}
              · {{ $t('tickets.db.tablesAllowed', { count: (connector.allowed_tables || []).length }, (connector.allowed_tables || []).length) }}
              · {{ $t('tickets.db.maskedColumns', { count: (connector.masked_columns || []).length }, (connector.masked_columns || []).length) }}
              · {{ $t('tickets.db.customerScoped', { count: Object.keys(connector.row_scope || {}).length }, Object.keys(connector.row_scope || {}).length) }}
            </div>
          </div>
          <label class="enable-toggle">
            <input
              type="checkbox"
              :checked="connector.enabled"
              @change="toggleEnabled(connector, ($event.target as HTMLInputElement).checked)"
            />
            {{ $t('tickets.db.active') }}
          </label>
          <button class="small-btn" @click="editTables(connector)">{{ $t('tickets.db.editTables') }}</button>
          <button class="small-btn danger" @click="removeConnector(connector)">{{ $t('common.delete') }}</button>
        </div>
      </div>

      <button v-if="!showForm" class="add-connector" @click="openCreateForm">
        ＋ {{ $t('tickets.db.connectDatabase') }}
      </button>

      <div v-if="showForm" class="create-form">
        <template v-if="!editingConnector">
          <div class="form-grid">
            <label class="form-field">
              <span class="field-label">{{ $t('tickets.db.name') }}</span>
              <input v-model="form.name" class="field-input" :placeholder="$t('tickets.db.namePlaceholder')" />
            </label>
            <label class="form-field">
              <span class="field-label">{{ $t('tickets.db.engine') }}</span>
              <select
                v-model="form.engine"
                class="field-input"
                @change="form.port = form.engine === 'mysql' ? 3306 : 5432"
              >
                <option value="postgresql">PostgreSQL</option>
                <option value="mysql">MySQL</option>
              </select>
            </label>
            <label class="form-field">
              <span class="field-label">{{ $t('tickets.db.host') }}</span>
              <input v-model="form.host" class="field-input mono" placeholder="db-replica.internal" />
            </label>
            <label class="form-field">
              <span class="field-label">{{ $t('tickets.db.port') }}</span>
              <input v-model.number="form.port" type="number" class="field-input mono" />
            </label>
            <label class="form-field">
              <span class="field-label">{{ $t('tickets.db.database') }}</span>
              <input v-model="form.database" class="field-input mono" />
            </label>
            <label class="form-field">
              <span class="field-label">{{ $t('tickets.db.username') }}</span>
              <input v-model="form.username" class="field-input mono" placeholder="readonly_user" />
            </label>
            <label class="form-field">
              <span class="field-label">{{ $t('tickets.db.password') }}</span>
              <input v-model="form.password" type="password" class="field-input mono" />
            </label>
            <label class="form-field">
              <span class="field-label">{{ $t('tickets.db.maxRows') }}</span>
              <input v-model.number="form.max_rows" type="number" min="1" max="1000" class="field-input mono" />
            </label>
          </div>
          <!-- SSH TUNNEL -->
          <div class="ssh-block">
            <label class="ssh-toggle">
              <input v-model="form.ssh_enabled" type="checkbox" />
              <span>
                {{ $t('tickets.db.sshTunnel') }}
                <span class="ssh-hint">{{ $t('tickets.db.sshHint') }}</span>
              </span>
            </label>
            <div v-if="form.ssh_enabled" class="ssh-fields">
              <p class="ssh-note">
                {{ $t('tickets.db.sshNote') }}
              </p>
              <div class="form-grid">
                <label class="form-field">
                  <span class="field-label">{{ $t('tickets.db.sshHost') }}</span>
                  <input v-model="form.ssh_host" class="field-input mono" placeholder="bastion.example.com" />
                </label>
                <label class="form-field">
                  <span class="field-label">{{ $t('tickets.db.sshPort') }}</span>
                  <input v-model.number="form.ssh_port" type="number" class="field-input mono" />
                </label>
                <label class="form-field">
                  <span class="field-label">{{ $t('tickets.db.sshUsername') }}</span>
                  <input v-model="form.ssh_username" class="field-input mono" placeholder="ec2-user" />
                </label>
                <label class="form-field">
                  <span class="field-label">{{ $t('tickets.db.authentication') }}</span>
                  <select v-model="form.ssh_auth" class="field-input">
                    <option value="key">{{ $t('tickets.db.privateKeyOption') }}</option>
                    <option value="password">{{ $t('tickets.db.password') }}</option>
                  </select>
                </label>
                <label v-if="form.ssh_auth === 'password'" class="form-field wide">
                  <span class="field-label">{{ $t('tickets.db.sshPassword') }}</span>
                  <input v-model="form.ssh_password" type="password" class="field-input mono" />
                </label>
                <template v-else>
                  <label class="form-field wide">
                    <span class="field-label">{{ $t('tickets.db.privateKey') }}</span>
                    <textarea
                      v-model="form.ssh_private_key"
                      class="field-input mono key-input"
                      rows="4"
                      placeholder="-----BEGIN OPENSSH PRIVATE KEY-----&#10;…"
                    ></textarea>
                  </label>
                  <label class="form-field">
                    <span class="field-label">{{ $t('tickets.db.passphrase') }}</span>
                    <input v-model="form.ssh_private_key_passphrase" type="password" class="field-input mono" />
                  </label>
                </template>
              </div>
            </div>
          </div>

          <p class="tip-note">
            {{ $t('tickets.db.tip') }}
          </p>
        </template>
        <div v-else class="editing-note">
          <i18n-t keypath="tickets.db.editingAccess" tag="span">
            <template #name><strong>{{ editingConnector.name }}</strong></template>
          </i18n-t>
        </div>

        <div class="discover-row">
          <button
            class="small-btn"
            :disabled="isDiscovering"
            @click="discover"
          >
            {{ isDiscovering ? $t('tickets.db.connecting') : discoveredTables ? $t('tickets.db.retest') : $t('tickets.db.test') }}
          </button>
          <span v-if="discoveredTables" class="discover-result">
            <font-awesome-icon :icon="['fas', 'check']" />
            {{ $t('tickets.db.discovered', { count: discoveredTables.length }, discoveredTables.length) }}
          </span>
          <span v-else-if="discoverError" class="discover-error">{{ discoverError }}</span>
        </div>

        <div v-if="discoveredTables && scopedTableCount" class="scope-key-row">
          <label class="scope-label">
            {{ $t('tickets.db.matchBy') }}
            <select v-model="rowScopeKey" class="scope-select">
              <option value="email">{{ $t('tickets.db.emailAddress') }}</option>
              <option value="phone">{{ $t('tickets.db.phoneNumber') }}</option>
            </select>
          </label>
          <span class="scope-key-hint">
            <template v-if="rowScopeKey === 'email'">
              {{ $t('tickets.db.matchEmail') }}
            </template>
            <template v-else>
              {{ $t('tickets.db.matchPhone') }}
            </template>
          </span>
        </div>

        <!-- ALLOWLIST TREE -->
        <div v-if="discoveredTables" class="table-tree">
          <div v-for="(tables, schema) in tablesBySchema" :key="schema" class="schema-group">
            <div class="schema-label mono">{{ schema }}</div>
            <div v-for="table in tables" :key="tableKey(table)" class="table-row-wrap">
              <div class="table-row">
                <label class="table-check">
                  <input
                    type="checkbox"
                    :checked="selectedTables.has(tableKey(table))"
                    @change="toggleTable(table, ($event.target as HTMLInputElement).checked)"
                  />
                  <span class="table-name mono">{{ table.table }}</span>
                  <span class="col-count">{{ $t('tickets.db.cols', { count: table.columns.length }, table.columns.length) }}</span>
                  <span v-if="rowScope[tableKey(table)]" class="scope-chip mono">
                    <font-awesome-icon :icon="['fas', 'user-shield']" />
                    {{ rowScope[tableKey(table)] }}
                  </span>
                </label>
                <button
                  v-if="selectedTables.has(tableKey(table))"
                  class="mask-toggle"
                  @click="expandedTable = expandedTable === tableKey(table) ? null : tableKey(table)"
                >
                  {{ expandedTable === tableKey(table) ? $t('tickets.db.hideColumns') : $t('tickets.db.columnMasking') }}
                </button>
              </div>
              <div v-if="expandedTable === tableKey(table)" class="column-list">
                <div v-for="column in table.columns" :key="column.name" class="column-row">
                  <span class="column-name mono">{{ column.name }}</span>
                  <span class="column-type">{{ column.type }}</span>
                  <button
                    class="mask-pill"
                    :class="{ masked: maskedColumns.has(column.name.toLowerCase()) }"
                    @click="toggleMask(column.name, !maskedColumns.has(column.name.toLowerCase()))"
                  >
                    {{ maskedColumns.has(column.name.toLowerCase()) ? $t('tickets.db.masked') : $t('tickets.db.visible') }}
                  </button>
                </div>
                <p class="mask-hint">
                  {{ $t('tickets.db.maskHint') }}
                </p>

                <div class="scope-row">
                  <label class="scope-label">
                    {{ $t('tickets.db.restrict') }}
                    <select
                      class="scope-select mono"
                      :value="rowScope[tableKey(table)] || ''"
                      @change="setRowScope(table, ($event.target as HTMLSelectElement).value)"
                    >
                      <option value="">{{ $t('tickets.db.notRestricted') }}</option>
                      <option v-for="column in table.columns" :key="column.name" :value="column.name">
                        {{ column.name }}
                      </option>
                    </select>
                  </label>
                  <p class="mask-hint">
                    {{ $t('tickets.db.restrictHint') }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="form-actions">
          <button class="cancel-btn" @click="showForm = false; editingConnector = null">{{ $t('common.cancel') }}</button>
          <button
            v-if="discoveredTables"
            class="save-btn"
            :disabled="isSaving"
            @click="saveConnector"
          >
            {{ isSaving ? $t('tickets.db.saving') : editingConnector ? $t('tickets.db.saveChanges') : $t('tickets.db.saveConnector') }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.db-connectors {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.state-note {
  font-size: 12.5px;
  color: var(--muted);
  padding: 12px 14px;
  background: var(--surface);
  border: 1px solid var(--o07);
  border-radius: 11px;
}
.connector-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.connector-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 15px;
  background: var(--surface);
  border: 1px solid var(--o08);
  border-radius: 12px;
}
.connector-main {
  flex: 1;
  min-width: 0;
}
.connector-name {
  font-size: 13.5px;
  font-weight: var(--font-weight-semibold);
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.engine-tag {
  font-size: 9.5px;
  color: var(--c-teal);
  background: var(--teal-bg-10);
  padding: 1px 7px;
  border-radius: 6px;
  text-transform: uppercase;
}
.test-tag {
  font-size: 9.5px;
  color: var(--c-danger);
  background: color-mix(in srgb, var(--c-danger) 10%, transparent);
  padding: 1px 7px;
  border-radius: 6px;
}
.test-tag.ok {
  color: var(--c-positive);
  background: color-mix(in srgb, var(--c-positive) 10%, transparent);
}
.connector-sub {
  margin-top: 3px;
  font-size: 10.5px;
  color: var(--faint);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mono {
  font-family: var(--font-mono);
}
.enable-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text3);
  cursor: pointer;
  flex-shrink: 0;
}
.small-btn {
  padding: 6px 12px;
  background: var(--o05);
  border: 1px solid var(--o10);
  color: var(--text);
  border-radius: 8px;
  font-size: 12px;
  cursor: pointer;
  flex-shrink: 0;
}
.small-btn.danger {
  color: var(--c-danger);
  border-color: color-mix(in srgb, var(--c-danger) 35%, transparent);
}
.small-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.add-connector {
  align-self: flex-start;
  padding: 9px 16px;
  background: transparent;
  border: 1.5px dashed var(--o14);
  color: var(--muted);
  border-radius: 11px;
  font-size: 13px;
  cursor: pointer;
}
.add-connector:hover {
  border-color: var(--accent-ink);
  color: var(--text);
}
.create-form {
  background: var(--surface);
  border: 1px solid var(--o10);
  border-radius: 13px;
  padding: 16px;
}
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 11px;
}
.form-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.field-label {
  font-size: 11px;
  color: var(--faint);
}
.field-input {
  padding: 8px 11px;
  background: var(--bg2);
  border: 1px solid var(--o10);
  border-radius: 9px;
  color: var(--text);
  font-size: 12.5px;
  outline: none;
}
.tip-note {
  margin: 12px 0 0;
  font-size: 11.5px;
  color: var(--muted);
  line-height: 1.5;
}
.ssh-block {
  margin-top: 14px;
  border-top: 1px solid var(--o07);
  padding-top: 13px;
}
.ssh-toggle {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  font-size: 13px;
  color: var(--text3);
  cursor: pointer;
}
.ssh-hint {
  color: var(--faint);
  font-size: 12px;
}
.ssh-fields {
  margin-top: 12px;
}
.ssh-note {
  margin: 0 0 10px;
  font-size: 11.5px;
  color: var(--faint);
}
.key-input {
  resize: vertical;
  line-height: 1.4;
}
.editing-note {
  font-size: 13px;
  color: var(--text3);
}
.discover-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 13px;
  flex-wrap: wrap;
}
.discover-result {
  font-size: 12px;
  color: var(--c-positive);
}
.discover-error {
  font-size: 12px;
  color: var(--c-danger);
}
.table-tree {
  margin-top: 13px;
  border: 1px solid var(--o07);
  border-radius: 11px;
  max-height: 420px;
  overflow-y: auto;
}
.schema-group {
  padding: 6px 0;
}
.schema-label {
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--faint);
  padding: 6px 14px 4px;
}
.table-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 14px;
}
.table-row:hover {
  background: var(--o03);
}
.table-check {
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  min-width: 0;
}
.table-name {
  font-size: 12px;
  color: var(--text);
}
.col-count {
  font-size: 10.5px;
  color: var(--faint);
}
.mask-toggle {
  font-size: 11px;
  color: var(--accent-ink);
  background: var(--accent-bg-08);
  border: none;
  padding: 3px 9px;
  border-radius: 7px;
  cursor: pointer;
  flex-shrink: 0;
}
.column-list {
  margin: 4px 14px 10px 34px;
  border-left: 2px solid var(--o07);
  padding-left: 12px;
}
.column-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 3px 0;
}
.column-name {
  font-size: 11.5px;
  color: var(--text3);
  min-width: 140px;
}
.column-type {
  font-size: 10.5px;
  color: var(--faint);
  flex: 1;
}
.mask-pill {
  font-family: var(--font-mono);
  font-size: 10px;
  padding: 2px 9px;
  border-radius: 20px;
  border: 1px solid var(--o10);
  background: transparent;
  color: var(--muted2);
  cursor: pointer;
}
.mask-pill.masked {
  color: var(--c-warn);
  border-color: var(--c-warn);
  background: color-mix(in srgb, var(--c-warn) 10%, transparent);
}
.mask-hint {
  margin: 8px 0 0;
  font-size: 10.5px;
  color: var(--faint);
  line-height: 1.5;
}
.scope-row {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--o08);
}
.scope-label {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 11.5px;
  color: var(--muted2);
}
.scope-select {
  flex: 1;
  min-width: 0;
  padding: 6px 9px;
  background: var(--surface);
  border: 1px solid var(--o10);
  color: var(--text);
  border-radius: 8px;
  font-size: 11.5px;
}
.scope-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border-radius: 20px;
  font-size: 10px;
  color: var(--c-teal);
  background: color-mix(in srgb, var(--c-teal) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--c-teal) 30%, transparent);
}
.scope-key-row {
  margin: 14px 0 4px;
  padding: 11px 13px;
  background: var(--o05);
  border: 1px solid var(--o08);
  border-radius: 10px;
}
.scope-key-hint {
  display: block;
  margin-top: 7px;
  font-size: 10.5px;
  color: var(--faint);
  line-height: 1.5;
}
.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 14px;
}
.cancel-btn {
  padding: 8px 14px;
  background: var(--o05);
  border: 1px solid var(--o10);
  color: var(--muted);
  border-radius: 9px;
  font-size: 12.5px;
  cursor: pointer;
}
.save-btn {
  padding: 8px 17px;
  background: var(--accent-solid);
  color: var(--on-accent-solid);
  border: none;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
}
.save-btn:disabled {
  opacity: 0.5;
}
@media (max-width: 700px) {
  .form-grid {
    grid-template-columns: 1fr;
  }
  .connector-card {
    flex-wrap: wrap;
  }
}
</style>
