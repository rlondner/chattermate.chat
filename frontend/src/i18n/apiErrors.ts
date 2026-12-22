import { i18n } from './index'

/** Backend `detail` strings (exact match) -> errors.api.* message keys. Generated from the table below; extend by adding a key to locales/{en,fr}/errors.json. */
export const DETAIL_KEYS: Record<string, string> = {
  "Could not validate credentials": 'errors.api.couldNotValidate',
  "Invalid or revoked access token": 'errors.api.invalidAccessToken',
  "Authentication failed": 'errors.api.authFailed',
  "Not enough permissions": 'errors.api.notEnoughPermissions',
  "User is not associated with any organization": 'errors.api.noOrganization',
  "Organization not found or inactive": 'errors.api.orgInactive',
  "Incorrect email or password": 'errors.api.badLogin',
  "Login failed. Please try again later.": 'errors.api.loginFailedLater',
  "Invalid refresh token": 'errors.api.invalidRefreshToken',
  "Refresh token missing": 'errors.api.refreshTokenMissing',
  "Token refresh failed. Please try again later.": 'errors.api.refreshFailed',
  "Incorrect current password": 'errors.api.wrongCurrentPassword',
  "Current password is required": 'errors.api.currentPasswordRequired',
  "Enter your current password to change your email": 'errors.api.currentPasswordForEmail',
  "Use your profile settings to change your own password": 'errors.api.useProfileForPassword',
  "Email already registered": 'errors.api.emailTaken',
  "User not found": 'errors.api.userNotFound',
  "User not found or inactive": 'errors.api.userNotFoundInactive',
  "Role not found": 'errors.api.roleNotFound',
  "Invalid image file": 'errors.api.invalidImage',
  "Failed to update profile": 'errors.api.updateProfileFailed',
  "Failed to delete user": 'errors.api.deleteUserFailed',
  "Failed to update user": 'errors.api.updateUserFailed',
  "Failed to reset password": 'errors.api.resetPasswordFailed',
  "Failed to upload profile picture": 'errors.api.uploadPictureFailed',
  "Failed to delete profile picture": 'errors.api.deletePictureFailed',
  "Failed to update status": 'errors.api.updateStatusFailed',
  "Can only update own status": 'errors.api.ownStatusOnly',
  "No profile picture": 'errors.api.noProfilePicture',
  "Business hours must include all days of the week": 'errors.api.businessHoursDays',
  "Organization already exists": 'errors.api.orgExists',
  "Organization not found": 'errors.api.orgNotFound',
  "You can only delete your own organization": 'errors.api.ownOrgOnly',
  "Failed to update organization. Please try again later.": 'errors.api.orgUpdateFailed',
  "Failed to retrieve organization. Please try again later.": 'errors.api.orgLoadFailed',
  "Failed to delete organization. Please try again later.": 'errors.api.orgDeleteFailed',
  "Cannot delete default role": 'errors.api.defaultRoleDelete',
  "Cannot delete role that is assigned to users": 'errors.api.roleAssigned',
  "Cannot modify default role": 'errors.api.defaultRoleModify',
  "Role with this name already exists": 'errors.api.roleNameTaken',
  "Permission not found": 'errors.api.permissionNotFound',
  "Invalid permission": 'errors.api.invalidPermission',
  "Agent not found": 'errors.api.agentNotFound',
  "Failed to generate instructions": 'errors.api.generateInstructionsFailed',
  "Failed to upload photo": 'errors.api.uploadPhotoFailed',
  "Only JPEG, PNG and WebP images are allowed": 'errors.api.imageTypes',
  "Prompt cannot be empty": 'errors.api.promptEmpty',
  "Prompt exceeds maximum length of 1000 characters": 'errors.api.promptTooLong',
  "This is your only agent. Create another one before deleting it.": 'errors.api.onlyAgent',
  "Workflow not found": 'errors.api.workflowNotFound',
  "No AI configuration found for your organization": 'errors.api.noAiConfig',
  "Failed to update agent groups": 'errors.api.updateGroupsFailed',
  "Ticket not found": 'errors.api.ticketNotFound',
  "Customer not found": 'errors.api.customerNotFound',
  "Assignee not found": 'errors.api.assigneeNotFound',
  "Group not found": 'errors.api.groupNotFound',
  "Failed to create ticket": 'errors.api.createTicketFailed',
  "Failed to update ticket": 'errors.api.updateTicketFailed',
  "Only resolved or closed tickets can be reopened": 'errors.api.reopenOnly',
  "Run not found": 'errors.api.runNotFound',
  "Session not found": 'errors.api.sessionNotFound',
  "A knowledge source with this title already exists": 'errors.api.knowledgeTitleExists',
  "Failed to add URLs": 'errors.api.addUrlsFailed',
  "Failed to add text source": 'errors.api.addTextFailed',
  "Failed to delete knowledge source": 'errors.api.deleteKnowledgeFailed',
  "Failed to upload files": 'errors.api.uploadFilesFailed',
  "Knowledge is already linked to this agent": 'errors.api.knowledgeLinked',
  "Knowledge source not found": 'errors.api.knowledgeNotFound',
  "Subpage name already exists. Please use a unique name.": 'errors.api.subpageExists',
  "This source can't be removed while it is processing": 'errors.api.sourceProcessing',
  "Unauthorized": 'errors.api.unauthorized',
  "Person not found": 'errors.api.personNotFound',
  "Add an email or phone first — this person is anonymous": 'errors.api.personAnonymous',
  "People / Lead Management is not available in your current plan. Upgrade your plan to turn it on.": 'errors.api.peopleNotInPlan',
  "Widget Apps feature is not available in your current plan. Upgrade your plan to turn it on.": 'errors.api.widgetAppsNotInPlan',
  "Workflow feature is not available in your current plan. Please upgrade to access this feature.": 'errors.api.workflowNotInPlan',
  "Failed to create widget app": 'errors.api.createWidgetAppFailed',
  "Failed to update widget app": 'errors.api.updateWidgetAppFailed',
  "Failed to delete widget app": 'errors.api.deleteWidgetAppFailed',
  "Failed to regenerate API key": 'errors.api.regenerateKeyFailed',
  "Failed to create workflow": 'errors.api.createWorkflowFailed',
  "Failed to update workflow": 'errors.api.updateWorkflowFailed',
  "Failed to delete workflow": 'errors.api.deleteWorkflowFailed',
  "Chat session not found": 'errors.api.chatNotFound',
  "Internal server error": 'errors.api.internalError',
}

type Params = Record<string, unknown>

function translate(key: string, params?: Params): string {
  const { t } = i18n.global
  return params ? t(key, params) : t(key)
}

/**
 * Turns an API failure into text for the dashboard, resolved at call time so it
 * follows the active locale. Known backend details are translated, a bare 401/403/
 * 404/429/5xx gets a generic message, validation arrays get one generic message, any
 * other backend text is shown as-is (a documented English exception, see
 * docs/i18n-english-remaining.md) and everything else falls back to `fallbackKey`.
 *
 * Dashboard code only: it must never be imported from widget code.
 */
export function apiErrorMessage(error: unknown, fallbackKey: string, params?: Params): string {
  const response = (error as { response?: { status?: unknown; data?: { detail?: unknown } } } | null)?.response
  const detail = response?.data?.detail
  const status = typeof response?.status === 'number' ? response.status : undefined

  if (typeof detail === 'string' && detail) {
    const key = Object.prototype.hasOwnProperty.call(DETAIL_KEYS, detail) ? DETAIL_KEYS[detail] : undefined
    return key ? translate(key) : detail
  }
  if (Array.isArray(detail) && detail.length > 0) return translate('errors.validation')
  if (detail && typeof detail === 'object') {
    const { details, error: reason } = detail as { details?: unknown; error?: unknown }
    const text = [details, reason].find((v): v is string => typeof v === 'string' && v !== '')
    if (text) return text
  }
  if (status === 401 || status === 403 || status === 404 || status === 429) return translate(`errors.http.${status}`)
  if (status !== undefined && status >= 500) return translate('errors.http.500')
  return translate(fallbackKey, params)
}
