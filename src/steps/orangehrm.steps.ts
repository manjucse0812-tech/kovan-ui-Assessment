import { Given, When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'assert';
import path from 'path';
import xlsx from 'xlsx';
import { CandidateDetails, OrangeHrmPom } from '../pom/OrangeHrmPom';
import { page } from '../support/hooks';

interface LoginData {
  username: string;
  password: string;
}

let orangeHrmPom: OrangeHrmPom;
let candidate: CandidateDetails;

function randomLetters(length: number) {
  const letters = 'abcdefghijklmnopqrstuvwxyz';

  return Array.from({ length }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
}

function getLoginData(): LoginData {
  const filePath = path.resolve(process.cwd(), 'src', 'test-data', 'loginData.xlsx');
  const workbook = xlsx.readFile(filePath);
  const sheet = workbook.Sheets.Login;
  const rows = xlsx.utils.sheet_to_json<Record<string, string>>(sheet);
  const loginData = rows[0];

  if (!loginData?.username || !loginData?.password) {
    throw new Error('Login test data must have username and password columns');
  }

  return {
    username: loginData.username,
    password: loginData.password,
  };
}

Given('I open the OrangeHRM login page', async function () {
  orangeHrmPom = new OrangeHrmPom(page);
  await orangeHrmPom.openLoginPage();
});

When('I login with credentials from Excel', async function () {
  const loginData = getLoginData();
  await orangeHrmPom.login(loginData.username, loginData.password);
});

Then('I should be logged in to the dashboard', async function () {
  assert.ok(await orangeHrmPom.isDashboardDisplayed(), 'Expected dashboard heading after login');
});

When('I go to the Recruitment page', async function () {
  const candidateSuffix = randomLetters(6);

  candidate = {
    firstName: `Manju${candidateSuffix}`,
    lastName: 'Mani',
    vacancy: 'Senior QA Lead',
    email: `manju.${Date.now()}@yopmail.com`,
    contactNumber: '9344551762',
    resumePath: path.resolve(process.cwd(), 'src', 'test-data', 'sample-resume.txt'),
    keywords: 'QA Automation Testing',
    comment: 'QA',
  };

  await orangeHrmPom.openRecruitmentPage();
});

When('I open the Add Candidate form', async function () {
  await orangeHrmPom.openAddCandidateForm();
});

When('I enter candidate name details', async function () {
  await orangeHrmPom.enterCandidateName(candidate.firstName, candidate.lastName);
});

When('I select the Senior QA Lead vacancy', async function () {
  await orangeHrmPom.selectCandidateVacancy(candidate.vacancy);
});

When('I enter candidate contact details', async function () {
  await orangeHrmPom.enterCandidateContact(candidate.email, candidate.contactNumber);
});

When('I upload the candidate resume', async function () {
  await orangeHrmPom.uploadCandidateResume(candidate.resumePath);
});

When('I enter candidate keywords and comment', async function () {
  await orangeHrmPom.enterCandidateNotes(candidate.keywords, candidate.comment);
});

When('I save the candidate', async function () {
  await orangeHrmPom.saveCandidate();
});

Then('the candidate should be added successfully', async function () {
  assert.ok(await orangeHrmPom.isCandidateAdded(), 'Expected candidate to be added successfully');
});

When('I return to the Recruitment page', async function () {
  await orangeHrmPom.openRecruitmentPage();
});

Then('the candidate should appear in the recruitment candidate list', async function () {
  assert.ok(
    await orangeHrmPom.isCandidateVisibleInList(candidate.firstName, candidate.lastName),
    'Expected candidate to appear in recruitment candidate list',
  );
});
