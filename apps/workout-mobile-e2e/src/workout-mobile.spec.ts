import { test, expect, type APIRequestContext } from '@playwright/test';

async function resetIsolatedDatabase(request: APIRequestContext) {
  const response = await request.post('/api/rpc', {
    data: {
      repository: '__admin',
      method: 'resetDatabase',
      args: [],
    },
  });
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as {
    result: { reset: boolean; sqliteFilePath: string };
  };
  expect(body.result.reset).toBe(true);
  expect(body.result.sqliteFilePath).not.toContain('.workout-local.sqlite');
}

test.describe('Workout App Mobile E2E Suite (Isolated SQLite & Automatic Server Lifecycle)', () => {
  test.beforeEach(async ({ request }) => {
    await resetIsolatedDatabase(request);
  });

  test('boots the mobile app shell in a mobile viewport and navigates across Today, Mesocycles, Exercises, and Progress tabs', async ({
    page,
  }) => {
    await page.goto('/');

    const viewport = page.viewportSize();
    expect(viewport).toEqual({ width: 390, height: 844 });

    const appShell = page.getByTestId('workout-app-shell');
    await expect(appShell).toBeVisible();

    // Default initialTab is Today
    await expect(page.getByTestId('today-screen')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: "Today's Workout" })
    ).toBeVisible();
    await expect(
      page.getByText('No active Mesocycle scheduled.')
    ).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Primary Bottom Tabs' });

    // Navigate to Mesocycles
    await nav.getByRole('button', { name: /Mesocycles/ }).click();
    await expect(page.getByTestId('mesocycles-screen')).toBeVisible();
    await expect(page.getByTestId('meso-builder-step-1')).toBeVisible();

    // Navigate to Exercises
    await nav.getByRole('button', { name: /Exercises/ }).click();
    await expect(page.getByTestId('exercises-screen')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Exercise Catalog' })
    ).toBeVisible();
    await expect(
      page.getByText('90 Exercises • Local SQLite Offline')
    ).toBeVisible();

    // Navigate to Progress
    await nav.getByRole('button', { name: /Progress/ }).click();
    await expect(page.getByTestId('progress-screen')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Volume & Progression' })
    ).toBeVisible();

    // Navigate back to Today
    await nav.getByRole('button', { name: /Today/ }).click();
    await expect(page.getByTestId('today-screen')).toBeVisible();
  });

  test('browses and filters the Exercise catalog, configures the Equipment Profile, and creates a custom Exercise that persists in SQLite across page reload', async ({
    page,
  }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Primary Bottom Tabs' });
    await nav.getByRole('button', { name: /Exercises/ }).click();

    await expect(
      page.getByText('90 Exercises • Local SQLite Offline')
    ).toBeVisible();

    // Configure Equipment Profile: toggle off Cable and Machine, then filter catalog by active Equipment Profile
    const profileSection = page.getByRole('region', {
      name: 'My Gym Equipment Profile',
    });
    await expect(profileSection.getByText('5 / 5 Active')).toBeVisible();

    await profileSection.getByRole('button', { name: /Cable/ }).click();
    await expect(profileSection.getByText('4 / 5 Active')).toBeVisible();

    await profileSection
      .getByLabel('Filter catalog by active Equipment Profile')
      .check();

    // Filter by Primary Muscle Group = Chest
    const muscleFilter = page.getByRole('region', {
      name: 'Filter by Primary Muscle Group',
    });
    await muscleFilter
      .getByRole('button', { name: 'Chest', exact: true })
      .click();

    // Cable Chest Flye should be excluded because Cable is toggled off in Equipment Profile
    await expect(
      page.getByText('Barbell Bench Press', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('Cable Chest Flye', { exact: true })
    ).toHaveCount(0);

    // Uncheck filter by active Equipment Profile and reset muscle filter to All
    await profileSection
      .getByLabel('Filter catalog by active Equipment Profile')
      .click();
    await expect(
      profileSection.getByLabel('Filter catalog by active Equipment Profile')
    ).not.toBeChecked();
    await muscleFilter.getByRole('button', { name: /All Muscles/ }).click();

    // Create a custom Exercise
    await page.getByTestId('open-custom-exercise-modal').click();
    const modal = page.getByTestId('custom-exercise-modal');
    await expect(modal).toBeVisible();

    await modal.getByLabel('Exercise Name').fill(' Atlantis Pendulum Squat ');
    await modal.getByLabel('Primary Muscle Group').selectOption('Quads');
    await modal.getByRole('checkbox', { name: 'Glutes' }).click();
    await modal.getByLabel('Equipment Type').selectOption('Machine');
    await modal.getByLabel('Minimum Load Increment').fill('2.5');
    await modal.getByRole('button', { name: 'Save Custom Exercise' }).click();

    // Verify modal closes, detail view opens for the created Custom Exercise, and count is 91
    await expect(modal).toHaveCount(0);
    await expect(
      page.getByText('91 Exercises • Local SQLite Offline')
    ).toBeVisible();

    const detailView = page.getByTestId('exercise-detail-view');
    await expect(detailView).toBeVisible();
    await expect(
      detailView.getByRole('heading', { name: 'Atlantis Pendulum Squat' })
    ).toBeVisible();
    await expect(
      detailView.getByText('MV: 4 • MEV: 6 • MAV: 6 • MRV: 14')
    ).toBeVisible();

    // Reload browser page and verify SQLite persisted both the Equipment Profile (4 / 5 Active) and the Custom Exercise (91 Exercises)
    await page.reload();
    await page
      .getByRole('navigation', { name: 'Primary Bottom Tabs' })
      .getByRole('button', { name: /Exercises/ })
      .click();

    await expect(
      page.getByText('91 Exercises • Local SQLite Offline')
    ).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'My Gym Equipment Profile' })
        .getByText('4 / 5 Active')
    ).toBeVisible();

    await page.getByLabel('Search exercises').fill('Atlantis Pendulum Squat');
    await expect(
      page.getByRole('button', { name: /Atlantis Pendulum Squat/ })
    ).toBeVisible();
  });

  test('completes the full hypertrophy training lifecycle: creates a Mesocycle schedule matrix, logs Set Rows & Biofeedback in Today Workout, re-prompts Biofeedback after an edit, finishes through the skipped-sets confirmation, inspects Volume Landmarks on Progress, and survives browser reload', async ({
    page,
  }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Primary Bottom Tabs' });

    // 1. Open Meso Builder from Today screen CTA
    await page.getByTestId('today-open-meso-builder').click();
    await expect(page.getByTestId('mesocycles-screen')).toBeVisible();

    // Step 1: Configure Mesocycle (Upper / Lower template, 4 Workouts/Wk, 5 Microcycles)
    const step1 = page.getByTestId('meso-builder-step-1');
    await step1
      .getByLabel('Mesocycle Name')
      .fill('E2E Hypertrophy Mesocycle #1');
    await step1.getByTestId('step-1-next').click();

    // Step 2: Verify Systemic Recovery Budget and proceed to Step 3
    const step2 = page.getByTestId('meso-builder-step-2');
    await expect(step2).toBeVisible();
    await expect(page.getByTestId('recovery-budget-meter')).toContainText(
      'Systemic Recovery Budget:'
    );
    await step2.getByTestId('step-2-next').click();

    // Step 3: Auto-Fill Exercise Slots using Equipment Profile and create the 5-Week Mesocycle
    const step3 = page.getByTestId('meso-builder-step-3');
    await expect(step3).toBeVisible();
    await step3.getByTestId('auto-fill-exercises-btn').click();
    await step3.getByTestId('confirm-create-mesocycle').click();

    // Verify Calendar Matrix renders with 5 Microcycles (W1..W4 RIR ramp + W5 Deload) and Weekly Direct Sets
    const matrix = page.getByTestId('mesocycle-calendar-matrix');
    await expect(matrix).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'E2E Hypertrophy Mesocycle #1' })
    ).toBeVisible();
    await expect(page.getByTestId('matrix-cell-w1-d1')).toContainText('NEXT');
    await expect(page.getByTestId('matrix-cell-w5-d4')).toContainText(
      'Planned'
    );

    const directSetsSummary = page.getByTestId('weekly-direct-sets-summary');
    await expect(directSetsSummary).toBeVisible();
    await expect(page.getByTestId('matrix-direct-sets-Chest')).toContainText(
      'direct sets/wk'
    );

    // 2. Navigate to Today tab to start Week 1 Day 1 Workout
    await nav.getByRole('button', { name: /Today/ }).click();
    await expect(page.getByTestId('today-screen')).toBeVisible();
    await expect(page.getByTestId('today-rir-badge')).toContainText(
      'Week 1 / 5 • 3 RIR'
    );
    await expect(page.getByTestId('today-preview-slot-1')).toBeVisible();

    await page.getByTestId('start-workout-btn').click();
    const activeLogger = page.getByTestId('active-workout-logger');
    await expect(activeLogger).toBeVisible();

    // 3. Log Pre-Exercise Soreness (Soreness = 1: Never got sore) for Slot 1 (Chest)
    const slot1Card = page.getByTestId('active-slot-card-1');
    await expect(slot1Card).toBeVisible();
    await slot1Card.getByTestId('soreness-option-Chest-1').click();
    await expect(slot1Card.getByTestId('slot-1-soreness-strip')).toContainText(
      '✓ 1: Never got sore'
    );

    // 4. Log Set 1 on Slot 1 (185 lbs x 10 reps) and mark Done -> verify Week 1 Set 1 carry-forward pre-fills remaining sets in Slot 1
    await page.getByLabel('Slot 1 Set 1 Load').fill('185');
    await expect(page.getByLabel('Slot 1 Set 1 Load')).toHaveValue('185');
    await page.getByLabel('Slot 1 Set 1 Reps').fill('10');
    await expect(page.getByLabel('Slot 1 Set 1 Reps')).toHaveValue('10');
    await page.getByLabel('Slot 1 Set 1 Done').click();
    await expect(page.getByLabel('Slot 1 Set 1 Done')).toBeChecked();

    await expect(page.getByLabel('Slot 1 Set 2 Load')).toHaveValue('185');
    await expect(page.getByLabel('Slot 1 Set 2 Reps')).toHaveValue('10');

    // Complete all remaining sets in Slot 1 to trigger the Post-Exercise Biofeedback Sheet
    const slot1DoneCheckboxes = slot1Card.locator(
      'input[type="checkbox"][aria-label*="Done"]'
    );
    const slot1SetCount = await slot1DoneCheckboxes.count();
    for (let i = 1; i < slot1SetCount; i++) {
      await slot1DoneCheckboxes.nth(i).click();
      await expect(slot1DoneCheckboxes.nth(i)).toBeChecked();
    }

    // 5. Submit Post-Exercise Biofeedback (Joint Pain = 0, Pump = 2, Workload = 2)
    const biofeedbackSheet = page.getByTestId(
      'post-exercise-biofeedback-sheet'
    );
    await expect(biofeedbackSheet).toBeVisible();
    await biofeedbackSheet.getByTestId('biofeedback-joint-pain-0').click();
    await biofeedbackSheet.getByTestId('biofeedback-pump-2').click();
    await biofeedbackSheet.getByTestId('biofeedback-workload-2').click();

    await expect(
      biofeedbackSheet.getByTestId('biofeedback-engine-forecast')
    ).toContainText('Engine Forecast (Week 2):');
    await biofeedbackSheet
      .getByTestId('save-post-exercise-biofeedback-btn')
      .click();

    await expect(
      slot1Card.getByTestId('slot-1-biofeedback-summary')
    ).toContainText('Biofeedback Logged:');

    // 6. Reload page mid-workout to verify offline-first SQLite persistence of in-progress Set Rows & Biofeedback
    await page.reload();
    await expect(page.getByTestId('active-workout-logger')).toBeVisible();
    await expect(page.getByLabel('Slot 1 Set 1 Load')).toHaveValue('185');
    await expect(page.getByLabel('Slot 1 Set 1 Reps')).toHaveValue('10');
    await expect(page.getByLabel('Slot 1 Set 1 Done')).toBeChecked();
    await expect(page.getByTestId('slot-1-biofeedback-summary')).toContainText(
      'Biofeedback Logged:'
    );

    // 6b. JEF-46: editing a logged value after saving Biofeedback clears it. The slot must be
    // rated again before the Workout can be finished — Finish opens the Biofeedback sheet.
    await page.getByLabel('Slot 1 Set 1 Load').fill('190');
    await expect(page.getByLabel('Slot 1 Set 1 Load')).toHaveValue('190');
    await page.getByLabel('Slot 1 Set 1 Load').fill('185');
    await expect(page.getByLabel('Slot 1 Set 1 Load')).toHaveValue('185');

    await expect(page.getByTestId('slot-1-biofeedback-summary')).toHaveCount(0);
    await expect(page.getByTestId('finish-guard')).toContainText(
      'Finish is blocked until Post-Exercise Biofeedback is saved for:'
    );
    await page.getByTestId('finish-workout-btn').click();
    await expect(
      page.getByTestId('post-exercise-biofeedback-sheet')
    ).toBeVisible();
    await expect(page.getByTestId('active-workout-logger')).toBeVisible();
    await page
      .getByTestId('post-exercise-biofeedback-sheet')
      .getByTestId('save-post-exercise-biofeedback-btn')
      .click();
    await expect(page.getByTestId('slot-1-biofeedback-summary')).toContainText(
      'Biofeedback Logged:'
    );
    await expect(page.getByTestId('finish-guard')).toHaveCount(0);

    // 6b'. JEF-46: unticking a completed set after rating clears the Biofeedback as well. The
    // sheet must not open mid-exercise, but the guard returns and Finish routes to the sheet
    // rather than straight to the skipped-sets confirmation.
    const slot1LastDone = slot1DoneCheckboxes.nth(slot1SetCount - 1);
    await slot1LastDone.click();
    await expect(slot1LastDone).not.toBeChecked();
    await expect(page.getByTestId('slot-1-biofeedback-summary')).toHaveCount(0);
    await expect(
      page.getByTestId('post-exercise-biofeedback-sheet')
    ).toHaveCount(0);
    await expect(page.getByTestId('finish-guard')).toContainText(
      'Finish is blocked until Post-Exercise Biofeedback is saved for:'
    );
    await page.getByTestId('finish-workout-btn').click();
    await expect(page.getByTestId('skipped-sets-confirm')).toHaveCount(0);
    await expect(
      page.getByTestId('post-exercise-biofeedback-sheet')
    ).toBeVisible();
    await page
      .getByTestId('post-exercise-biofeedback-sheet')
      .getByTestId('save-post-exercise-biofeedback-btn')
      .click();
    await expect(page.getByTestId('slot-1-biofeedback-summary')).toContainText(
      'Biofeedback Logged:'
    );
    await expect(page.getByTestId('finish-guard')).toHaveCount(0);

    // Completing the set again is another edit: it clears the Biofeedback and the sheet
    // opens on its own once every set is completed.
    await slot1LastDone.click();
    await expect(slot1LastDone).toBeChecked();
    await expect(page.getByTestId('slot-1-biofeedback-summary')).toHaveCount(0);
    await expect(
      page.getByTestId('post-exercise-biofeedback-sheet')
    ).toBeVisible();
    await page
      .getByTestId('post-exercise-biofeedback-sheet')
      .getByTestId('save-post-exercise-biofeedback-btn')
      .click();
    await expect(page.getByTestId('slot-1-biofeedback-summary')).toContainText(
      'Biofeedback Logged:'
    );
    await expect(page.getByTestId('finish-guard')).toHaveCount(0);

    // 6c. JEF-46: every other slot is still blank, so Finish asks to confirm what will be
    // logged as skipped — naming the blank slots, but not the fully logged Slot 1.
    await page.getByTestId('finish-workout-btn').click();
    const skippedConfirm = page.getByTestId('skipped-sets-confirm');
    await expect(skippedConfirm).toContainText(
      "They'll be logged as skipped and won't count toward next week"
    );
    const slot1ExerciseName = (
      await slot1Card.locator('h2').first().innerText()
    ).trim();
    const slot2ExerciseName = (
      await page
        .getByTestId('active-slot-card-2')
        .locator('h2')
        .first()
        .innerText()
    ).trim();
    await expect(skippedConfirm).toContainText(
      `${slot2ExerciseName} — sets 1, 2, 3`
    );
    await expect(skippedConfirm).not.toContainText(
      `${slot1ExerciseName} — set`
    );

    // Cancel returns to the logger with the blank sets exactly as they were.
    await skippedConfirm.getByTestId('cancel-finish-skipped-sets-btn').click();
    await expect(skippedConfirm).toHaveCount(0);
    await expect(page.getByTestId('active-workout-logger')).toBeVisible();
    await expect(page.getByLabel('Slot 2 Set 1 Done')).not.toBeChecked();
    await expect(
      page.getByRole('button', { name: 'Remove Slot 2 Set 1' })
    ).toBeVisible();

    // Finish Workout: confirming the skipped sets completes it
    await page.getByTestId('finish-workout-btn').click();
    await expect(skippedConfirm).toBeVisible();
    await skippedConfirm.getByTestId('confirm-finish-skipped-sets-btn').click();

    // Today screen should now advance to Day 2 of 4
    await expect(page.getByTestId('today-screen')).toBeVisible();
    await expect(page.getByTestId('today-meso-banner')).toContainText(
      'DAY 2 OF 4'
    );

    // 7. Navigate to Progress tab and verify Volume Landmarks (MV, MEV, MAV, MRV), e1RM Progression, and Biofeedback Trends
    await page
      .getByRole('navigation', { name: 'Primary Bottom Tabs' })
      .getByRole('button', { name: /Progress/ })
      .click();

    const progressScreen = page.getByTestId('progress-screen');
    await expect(progressScreen).toBeVisible();

    const volumeLandmarksCard = page.getByTestId('volume-landmarks-card');
    await expect(volumeLandmarksCard).toBeVisible();

    const chestLandmarkRow = page.getByTestId('landmark-row-Chest');
    await expect(chestLandmarkRow).toContainText('Chest (Emphasize)');
    await expect(chestLandmarkRow).toContainText(
      `${slot1SetCount} completed /`
    );
    await expect(chestLandmarkRow).toContainText('MV:4');
    await expect(chestLandmarkRow).toContainText('MEV:6');
    await expect(chestLandmarkRow).toContainText('MAV:6');
    await expect(chestLandmarkRow).toContainText('MRV:16');

    await expect(page.getByTestId('exercise-progression-card')).toContainText(
      '185×10'
    );
    await expect(page.getByTestId('biofeedback-trend-Chest')).toContainText(
      'Soreness: 1 • Pump: 2 • Workload: 2 • Joint Pain: 0'
    );
  });
});
