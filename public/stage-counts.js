// Single source of stage classification and counts for the Floor HUD and Flow.
export function isErrorAgent(a) {
  return a.status === "error" || a.status === "failed";
}

export function isReviewAgent(a) {
  return Boolean(a.status === "pr_open" || a.status === "in_review" || a.pr_open);
}

export function stageOfAgent(a) {
  if (isErrorAgent(a) || isReviewAgent(a)) return "review";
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
  const build = running.length;
  const review = reviews.length + errored.length;
  return {
    plan: build > 0 || review > 0 ? 1 : 0,
    dispatch: running.length,
    build,
    review,
  };
}
