-- CreateTable
CREATE TABLE "Case" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "caseId" TEXT NOT NULL,
    "customer" TEXT NOT NULL,
    "contact" TEXT,
    "method" TEXT,
    "issue" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'Medium',
    "status" TEXT NOT NULL DEFAULT 'Open',
    "observations" TEXT NOT NULL,
    "actions" TEXT NOT NULL,
    "tacSupport" TEXT,
    "resolution" TEXT,
    "conclusion" TEXT,
    "tags" TEXT NOT NULL,
    "timeline" TEXT,
    "matchKeywords" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Note" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "folder" TEXT NOT NULL DEFAULT 'General',
    "summary" TEXT,
    "tags" TEXT NOT NULL,
    "keywords" TEXT,
    "relatedTopics" TEXT,
    "hasCode" BOOLEAN NOT NULL DEFAULT false,
    "codeLanguage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Case_caseId_key" ON "Case"("caseId");
