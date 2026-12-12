// Check my test choice (R4): does the test a student chose fit their variables?
//
// Owner decision U4: choosing the test is graded (MC 427 A01 and A02, the MC 451 and MC 501
// Inferencing rubrics), so the student picks the test and this only says whether it fits. The rules are the ones the three
// courses teach: chi-square for two categories, Welch t-test for a number across two groups,
// one-way ANOVA for three or more groups, correlation for two numbers, and regression for a
// number predicted from a number or a two-group category (a dummy variable; MC 451 S26 and
// MC 501 W13, owner q-20261118-0009 = b).
// Owner, 2026-11-17: every restriction note says the course's rule AND what the method allows,
// "In this course: <rule>. In general: <what the method allows>", so a course rule is never
// learned as a limit of the method.
// Pure: no VS Code API, so the unit tests and the Copilot tool share it.

export type OutcomeKind = 'categorical' | 'numeric';
export type ComparisonKind = 'categorical-two-groups' | 'categorical-three-plus-groups' | 'numeric';
export type TestId = 'chi-square' | 't-test' | 'anova' | 'regression' | 'correlation';

export const TEST_LABEL: Record<TestId, string> = {
  'chi-square': 'chi-square test of independence',
  't-test': 'Welch t-test',
  anova: 'one-way ANOVA',
  regression: 'linear regression',
  correlation: 'correlation (Pearson\'s r)',
};

export const OUTCOME_LABEL: Record<OutcomeKind, string> = {
  categorical: 'a category (a label such as yes or no, or a channel type)',
  numeric: 'a number (a count, a length, a score)',
};

export const COMPARISON_LABEL: Record<ComparisonKind, string> = {
  'categorical-two-groups': 'a category with two groups',
  'categorical-three-plus-groups': 'a category with three or more groups',
  numeric: 'a number',
};

export interface TestVerdict {
  /** True when the chosen test fits the variables. */
  fits: boolean;
  /** The tests that fit these variables (what "suggest" mode names). */
  fitting: TestId[];
  /** One or two plain sentences: why it fits, or what does not match. */
  reason: string;
}

/**
 * The course's rules differ in one place: MC 451 and MC 501 teach a regression on a two-group
 * dummy variable; MC 427 does not (its regression takes two numbers). dummyRegression is false
 * only for MC 427.
 */
export interface CourseRules {
  dummyRegression: boolean;
}
const TAUGHT_DUMMY: CourseRules = { dummyRegression: true };

/** The tests that fit an outcome compared across, or predicted from, another variable. */
export function fittingTests(outcome: OutcomeKind, comparison: ComparisonKind, rules: CourseRules = TAUGHT_DUMMY): TestId[] {
  if (outcome === 'categorical') {
    // Two categories: whether they go together. A number explaining a category is beyond these courses.
    return comparison === 'numeric' ? [] : ['chi-square'];
  }
  // Two groups: a t-test, or (MC 451 and MC 501) a regression with the category as a dummy coded 0 and 1
  if (comparison === 'categorical-two-groups') return rules.dummyRegression ? ['t-test', 'regression'] : ['t-test'];
  if (comparison === 'categorical-three-plus-groups') return ['anova'];
  return ['regression', 'correlation'];
}

// Where a test the course rules out still works in general for these exact variables. The note
// then says so, so "Does not fit" reads as the course's rule, not a fault in the method.
const WORKS_IN_GENERAL: Partial<Record<TestId, ComparisonKind[]>> = {
  anova: ['categorical-two-groups'],
  regression: ['categorical-two-groups', 'categorical-three-plus-groups'],
  correlation: ['categorical-two-groups'],
};
const COURSE_RULE_ONLY =
  'Your choice would work in general; it does not fit because this course uses a different test for these variables.';

/** Check the student's choice. Never picks for them: the verdict is about the choice given. */
export function checkTestChoice(outcome: OutcomeKind, comparison: ComparisonKind, chosen: TestId, rules: CourseRules = TAUGHT_DUMMY): TestVerdict {
  const fitting = fittingTests(outcome, comparison, rules);
  // The key sentence comes first: a notification shows only its first line until it is expanded
  const vars = `You have ${OUTCOME_LABEL[outcome].split(' (')[0]} compared across ${COMPARISON_LABEL[comparison]}.`;
  if (fitting.length === 0) {
    return {
      fits: false,
      fitting,
      reason:
        `None of the course's tests fits these variables. ${vars} ` +
        'In this course: the outcome is a number, or both variables are categories. ' +
        'In general: a category predicted from a number takes a logistic regression, which this course does not teach. ' +
        'Check that the outcome is the variable you are explaining; if the category is the outcome and the number explains it, ask your instructor.',
    };
  }
  if (fitting.includes(chosen)) {
    const dummy = chosen === 'regression' && comparison === 'categorical-two-groups' ? ` ${DUMMY}` : '';
    return { fits: true, fitting, reason: `${WHY[chosen]}${dummy} ${vars}` };
  }
  const needs = chosen === 'regression' && !rules.dummyRegression ? NEEDS_REGRESSION_NUMBERS_ONLY : NEEDS[chosen];
  const general = outcome === 'numeric' && WORKS_IN_GENERAL[chosen]?.includes(comparison) ? ` ${COURSE_RULE_ONLY}` : '';
  return { fits: false, fitting, reason: `${needs} ${vars}${general}` };
}

// MC 427's regression note: the course takes two numbers; a dummy variable is the general case
const NEEDS_REGRESSION_NUMBERS_ONLY =
  'In this course: a linear regression needs a number for the outcome and a number as the predictor. ' +
  'In general: a category also works as the predictor, recoded as dummy variables coded 0 and 1 (one fewer than the groups), but the outcome must be a number.';

// Why a test fits, in the courses' words
const WHY: Record<TestId, string> = {
  'chi-square': 'A chi-square test asks whether two categories go together, from the counts in each combination.',
  't-test': 'A Welch t-test compares the mean of a number between two groups, without assuming the groups spread out equally.',
  anova: 'A one-way ANOVA compares the mean of a number across three or more groups at once.',
  regression: 'A linear regression asks how much the outcome changes for each one-unit change in the predictor.',
  correlation: 'A correlation asks whether two numbers move together, and how strongly.',
};

// A regression on a two-group category: what the slope means
const DUMMY =
  'With a two-group category as the predictor, R codes it 0 and 1 (a dummy variable), and the slope is the gap between the two group means.';

// What each test needs, to explain a mismatch without naming the right answer. The course's rule
// comes first (the notification's first line); what the method allows in general follows.
const NEEDS: Record<TestId, string> = {
  'chi-square':
    'In this course: a chi-square test needs two categories. ' +
    'In general: it works only on counts of categories, so a number has to be cut into groups first, which throws away detail.',
  't-test':
    'In this course: a t-test needs a number for the outcome and a category with exactly two groups. ' +
    'In general: a t-test always compares two means at a time (two groups, or one group against a fixed value), so it cannot take a third group or a number as the predictor.',
  anova:
    'In this course: a one-way ANOVA needs a number for the outcome and a category with three or more groups. ' +
    'In general: ANOVA also works with exactly two groups, but its predictor is always a category, never a number.',
  regression:
    'In this course: a linear regression needs a number for the outcome and, as the predictor, a number or a category with two groups (a dummy variable coded 0 and 1). ' +
    'In general: a category with three or more groups also works, as several dummy variables (one fewer than the groups), but the outcome must be a number.',
  correlation:
    "In this course: a correlation needs two numbers. " +
    "In general: Pearson's r also works with a two-group category coded 0 and 1, but it cannot take a category with three or more groups, and a category as the outcome is not a correlation question.",
};
