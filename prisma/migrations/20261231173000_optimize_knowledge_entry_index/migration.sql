

-- Optimize Knowledge Hub sorting (eliminate filesort on WHERE kind = ? ORDER BY isPinned DESC, createdAt DESC)
DROP INDEX `knowledge_entries_kind_isPinned_createdAt_idx` ON `knowledge_entries`;
CREATE INDEX `knowledge_entries_kind_isPinned_createdAt_idx` ON `knowledge_entries`(`kind`, `isPinned` DESC, `createdAt` DESC);
