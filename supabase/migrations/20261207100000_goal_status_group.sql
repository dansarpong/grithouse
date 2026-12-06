-- A goal's status and achieved_on are written together (marking a goal achieved sets both, reopening
-- clears both), so they merge as one group: the newer stamp takes the pair, never one from each side.
-- Replaces the init migration's goal_merge trigger; src/core/merge.ts (MERGE_SPECS) mirrors it.

drop trigger goal_merge on public.goal;
create trigger goal_merge before update on public.goal
  for each row execute function private.merge_mutable('weights', 'status+achieved_on');
