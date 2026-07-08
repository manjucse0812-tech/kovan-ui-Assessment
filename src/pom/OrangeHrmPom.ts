import { Page } from 'playwright';

export interface CandidateDetails {
  firstName: string;
  lastName: string;
  vacancy: string;
  email: string;
  contactNumber: string;
  resumePath: string;
  keywords: string;
  comment: string;
}

export class OrangeHrmPom {
  private readonly loginUrl = 'https://opensource-demo.orangehrmlive.com/web/index.php/auth/login';

  private readonly usernameInput = this.page.locator('input[name="username"]');
  private readonly passwordInput = this.page.locator('input[name="password"]');
  private readonly loginButton = this.page.locator('button[type="submit"]');
  private readonly dashboardHeading = this.page.locator('h6').first();
  private readonly recruitmentLink = this.page.getByRole('link', { name: 'Recruitment' });
  private readonly addButton = this.page.getByRole('button', { name: /Add/ });
  private readonly saveButton = this.page.getByRole('button', { name: 'Save' });
  private readonly successToast = this.page.locator('.oxd-toast-content').filter({ hasText: /Successfully/i });
  private readonly applicationStage = this.page.locator('.orangehrm-recruitment-status').first();
  private readonly candidatesTable = this.page.locator('.orangehrm-container');

  constructor(private readonly page: Page) {}

  async openLoginPage() {
    await this.page.goto(this.loginUrl, { waitUntil: 'domcontentloaded' });
    await this.usernameInput.waitFor();
  }

  async login(username: string, password: string) {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.loginButton.click();
  }

  async isDashboardDisplayed() {
    await this.page.waitForURL(/\/dashboard\/index$/i, { timeout: 20000 });
    await this.dashboardHeading.waitFor({ timeout: 15000 });
    const headingText = await this.dashboardHeading.textContent();

    return headingText?.toLowerCase().includes('dashboard') ?? false;
  }

  async openRecruitmentPage() {
    await this.recruitmentLink.click();
    await this.page.waitForURL(/\/recruitment\/viewCandidates/i, { timeout: 20000 });
  }

  async openAddCandidateForm() {
    await this.addButton.click();
    await this.page.waitForURL(/\/recruitment\/addCandidate/i, { timeout: 20000 });
  }

  async enterCandidateName(firstName: string, lastName: string) {
    await this.page.getByRole('textbox', { name: 'First Name' }).fill(firstName);
    await this.page.getByRole('textbox', { name: 'Last Name' }).fill(lastName);
  }

  async selectCandidateVacancy(vacancy: string) {
    await this.page.locator('.oxd-select-text').click();
    await this.page.getByRole('option', { name: vacancy }).click();
  }

  async enterCandidateContact(email: string, contactNumber: string) {
    await this.page.getByRole('textbox', { name: 'Type here' }).first().fill(email);
    await this.page.getByRole('textbox', { name: 'Type here' }).nth(1).fill(contactNumber);
  }

  async uploadCandidateResume(resumePath: string) {
    await this.page.locator('input[type="file"]').setInputFiles(resumePath);
  }

  async enterCandidateNotes(keywords: string, comment: string) {
    await this.page.getByRole('textbox', { name: 'Enter comma seperated words...' }).fill(keywords);
    await this.page.locator('textarea').fill(comment);
  }

  async saveCandidate() {
    await this.saveButton.click();
  }

  async isCandidateAdded() {
    await this.successToast.waitFor({ timeout: 20000 });
    await this.page.waitForURL(/\/recruitment\/addCandidate\/\d+/i, { timeout: 20000 });
    await this.applicationStage.waitFor({ timeout: 20000 });

    return true;
  }

  async isCandidateVisibleInList(firstName: string, lastName: string) {
    const candidateName = `${firstName} ${lastName}`;

    await this.candidatesTable.waitFor({ timeout: 20000 });
    await this.candidatesTable.getByText(candidateName).waitFor({ timeout: 20000 });

    return true;
  }
}
