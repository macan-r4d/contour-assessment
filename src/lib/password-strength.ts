"use client";

import type { PasswordScore } from "@/domain/validation/password";

/**
 * Password strength estimation, loaded on demand.
 *
 * zxcvbn scores how *guessable* a password is rather than whether it ticks
 * character-class boxes, which is the difference between rejecting `Pa55word!`
 * and accepting it. It carries dictionaries of common passwords, names and
 * keyboard patterns to do that, so it is large — which is why it is behind a
 * dynamic `import()` and never reaches the initial bundle. Nobody downloads it
 * unless they are actually typing a new password.
 *
 * The estimate is advisory. Sign-up posts straight to GoTrue, so a determined
 * caller can skip this entirely; the enforced floor is the configured
 * requirements. See `src/domain/validation/password.ts`.
 */

export type PasswordStrength = {
  score: PasswordScore;
  /** zxcvbn's single most relevant criticism, if it has one. */
  warning: string | null;
  suggestions: string[];
};

type Estimator = {
  check: (
    password: string,
    userInputs?: (string | number)[],
  ) => {
    score: number;
    feedback: { warning: string | null; suggestions: string[] };
  };
};

let estimator: Promise<Estimator> | null = null;

/**
 * Loaded once per page, then reused.
 *
 * The language packs are CommonJS, so a dynamic import may hand them back
 * under `default` or as named exports depending on how the bundler interops
 * them. Reading both is cheaper than depending on which.
 */
function loadEstimator(): Promise<Estimator> {
  estimator ??= (async () => {
    const [core, commonModule, englishModule] = await Promise.all([
      import("@zxcvbn-ts/core"),
      import("@zxcvbn-ts/language-common"),
      import("@zxcvbn-ts/language-en"),
    ]);

    const common = commonModule.default ?? commonModule;
    const english = englishModule.default ?? englishModule;

    return new core.ZxcvbnFactory({
      dictionary: { ...common.dictionary, ...english.dictionary },
      graphs: common.adjacencyGraphs,
      translations: english.translations,
    }) as unknown as Estimator;
  })();

  return estimator;
}

/**
 * Score a password.
 *
 * `userInputs` should carry whatever the person has already typed about
 * themselves — name and email. zxcvbn penalises passwords derived from them,
 * which is the case a dictionary alone would miss: `Jordan2026!` is weak for
 * Jordan specifically and unremarkable for anyone else.
 */
export async function estimatePasswordStrength(
  password: string,
  userInputs: string[] = [],
): Promise<PasswordStrength> {
  const zxcvbn = await loadEstimator();
  const result = zxcvbn.check(
    password,
    userInputs.filter((input) => input.trim().length > 0),
  );

  return {
    score: result.score as PasswordScore,
    warning: result.feedback.warning || null,
    suggestions: result.feedback.suggestions ?? [],
  };
}
