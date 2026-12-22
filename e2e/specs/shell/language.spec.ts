import { test, expect, Dashboard, LoginPage, Sidebar } from '@e2e'

test.describe('dashboard language', () => {
  // A teammate made for the test, not the shared admin: the language is saved on
  // the user, so switching the admin would turn every parallel spec French.
  test('a signed-in teammate switches the dashboard to French, keeps it after a reload, and switches back @shell', async ({ makeMember, anonymousPage, browser }) => {
    const member = await makeMember()
    const login = new LoginPage(anonymousPage)
    const dashboard = new Dashboard(anonymousPage)
    const sidebar = new Sidebar(anonymousPage)
    try {
      await login.goto()
      await login.signIn(member.email, member.password)
      await expect(anonymousPage).not.toHaveURL(/\/login/)
      await dashboard.goto('/analytics')
      await expect(sidebar.link('Inbox')).toBeVisible()
      await expect(anonymousPage).toHaveTitle('Analytics · ChatterMate')

      await sidebar.accountMenuButton.click()
      await expect(sidebar.language('English')).toBeChecked()
      await sidebar.language('Français').click()
      await expect(sidebar.language('Français')).toBeChecked()
      await expect(dashboard.documentRoot).toHaveAttribute('lang', 'fr')
      await expect(sidebar.link('Boîte de réception')).toBeVisible()
      await expect(sidebar.link('Inbox')).toBeHidden()
      await expect(anonymousPage).toHaveTitle('Analyses · ChatterMate')

      // The choice is saved on the user and cached in the browser: a reload stays French
      await anonymousPage.reload()
      await expect(sidebar.link('Boîte de réception')).toBeVisible()
      await expect(dashboard.documentRoot).toHaveAttribute('lang', 'fr')
      await expect(anonymousPage).toHaveTitle('Analyses · ChatterMate')

      // The saved language comes back at sign-in: a fresh browser signs in straight to French
      const fresh = await browser.newContext()
      try {
        const freshPage = await fresh.newPage()
        const freshLogin = new LoginPage(freshPage)
        await freshLogin.goto()
        await freshLogin.signIn(member.email, member.password)
        await expect(freshPage).not.toHaveURL(/\/login/)
        await expect(new Sidebar(freshPage).link('Boîte de réception')).toBeVisible()
        await expect(new Dashboard(freshPage).documentRoot).toHaveAttribute('lang', 'fr')
      } finally {
        await fresh.close()
      }

      // And back to English. The reload closed the account menu, so open it again;
      // its trigger is labelled "Menu du compte : ..." while the UI is French.
      await sidebar.accountMenuButton.click()
      await expect(sidebar.languageSwitcher).toBeVisible()
      await expect(sidebar.language('Français')).toBeChecked()
      await sidebar.language('English').click()
      await expect(sidebar.language('English')).toBeChecked()
      await expect(sidebar.link('Inbox')).toBeVisible()
      await expect(dashboard.documentRoot).toHaveAttribute('lang', 'en')
      await expect(anonymousPage).toHaveTitle('Analytics · ChatterMate')
    } finally {
      // Throwaway user, but leave nothing behind should the test die half-way
      await member.api.patch('/users/me', { data: { language: 'EN' } })
    }
  })

  test('the sign-in page offers the language switch and remembers the choice @shell', async ({ anonymousPage }) => {
    const login = new LoginPage(anonymousPage)
    const dashboard = new Dashboard(anonymousPage)
    await login.goto()
    await expect(login.languageSwitcher).toBeVisible()
    await expect(login.language('English')).toBeChecked()

    await login.language('Français').click()
    await expect(login.language('Français')).toBeChecked()
    await expect(dashboard.documentRoot).toHaveAttribute('lang', 'fr')
    await expect(anonymousPage.getByRole('heading', { level: 1, name: 'Content de vous revoir' })).toBeVisible()
    await expect.poll(() => anonymousPage.evaluate(() => localStorage.getItem('cm-locale'))).toBe('fr')

    await anonymousPage.reload()
    await expect(login.language('Français')).toBeChecked()
    await expect(dashboard.documentRoot).toHaveAttribute('lang', 'fr')
    await expect(anonymousPage.getByRole('heading', { level: 1, name: 'Content de vous revoir' })).toBeVisible()
  })
})
