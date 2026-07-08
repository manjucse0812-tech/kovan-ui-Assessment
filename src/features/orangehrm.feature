Feature: OrangeHRM recruitment
  Background:
    Given I open the OrangeHRM login page
    When I login with credentials from Excel
    Then I should be logged in to the dashboard

  Scenario: Add candidate
    When I go to the Recruitment page
    And I open the Add Candidate form
    And I enter candidate name details
    And I select the Senior QA Lead vacancy
    And I enter candidate contact details
    And I upload the candidate resume
    And I enter candidate keywords and comment
    And I save the candidate
    Then the candidate should be added successfully
    When I return to the Recruitment page
    Then the candidate should appear in the recruitment candidate list
