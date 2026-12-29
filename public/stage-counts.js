// Single source of stage classification and counts for the Floor HUD and Flow.
export function isErrorAgent(a) {
  return a.status === "error" || a.status === "failed";
}

export function isReviewAgent(a) {
  return Boolean(a.status === "pr_open" || a.status === "in_review" || a.pr_open);
}

export function isCheckerAgent(a) {
  if (a.status !== "running") return false;
  if (a.stage === "checking" || a.owner_role === "checker" || a.role === "checker") return true;
  if (a.owner_role && a.owner_role !== "checker") return false;
  return /^\s*\[?checker\]?\s*:/i.test(String(a.title || a.working_on?.title || ""));
}

export function stageOfAgent(a) {
  if (isErrorAgent(a)) return "review";
  if (isCheckerAgent(a)) return "checking";
  if (isReviewAgent(a)) return "review";
  if (a.status === "running") return "build";
  return null;
}

export function stageWork(feed) {
  const cloud = feed && Array.isArray(feed.cloud_agents) ? feed.cloud_agents : [];
  const running = cloud.filter((a) => a.status === "running");
  const reviews = cloud.filter(isReviewAgent);
  const errored = cloud.filter(isErrorAgent);
  return { running, reviews, errored };
}

export function getStageCounts(feed) {
  const { running, reviews, errored } = stageWork(feed);
  const checking = running.filter(isCheckerAgent).length;
  const build = running.length - checking;
  const review = reviews.filter((a) => !isErrorAgent(a) && !isCheckerAgent(a)).length + errored.length;
  return {
    plan: build > 0 || review > 0 || checking > 0 ? 1 : 0,
    dispatch: running.length,
    build,
    review,
    checking,
  };
}
