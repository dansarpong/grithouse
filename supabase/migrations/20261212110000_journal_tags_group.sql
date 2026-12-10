-- Erasing a journal entry blanks body and enc and sets tags in one write, so the three merge as one
-- group: a concurrent edit with a newer stamp takes all of them, never its ciphertext with the
-- other device's erased tag. Replaces the init migration's journal_entry_merge trigger;
-- src/core/merge.ts (MERGE_SPECS) mirrors it.

drop trigger journal_entry_merge on public.journal_entry;
create trigger journal_entry_merge before update on public.journal_entry
  for each row execute function private.merge_mutable('', 'body+enc+tags');
