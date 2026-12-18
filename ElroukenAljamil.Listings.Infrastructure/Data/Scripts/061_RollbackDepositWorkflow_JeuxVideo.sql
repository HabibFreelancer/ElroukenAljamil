-- ============================================================
-- 061 ROLLBACK: Suppression Deposit Workflow — Jeux vidéo
-- Slug: jeux-video
-- Supprime dans l'ordre inverse des dépendances FK
-- ============================================================

DECLARE @menuId     INT;
DECLARE @jvCatId    INT;
DECLARE @workflowId INT;

SELECT @menuId = Id FROM Menus WHERE Slug = 'electronique';
IF @menuId IS NULL SELECT @menuId = Id FROM Menus WHERE Name LIKE N'%lectronique%';

SELECT @jvCatId    = Id FROM Categories       WHERE Slug = 'jeux-video' AND MenuId = @menuId;
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @jvCatId;

-- 1. StepFields
DELETE sf
FROM StepFields sf
INNER JOIN WorkflowSteps ws ON ws.Id = sf.StepId
WHERE ws.WorkflowId = @workflowId;

-- 2. WorkflowSteps
DELETE FROM WorkflowSteps WHERE WorkflowId = @workflowId;

-- 3. DepositWorkflow
DELETE FROM DepositWorkflows WHERE Id = @workflowId;

-- 4. Catégorie
--DELETE FROM Categories WHERE Id = @jvCatId;

PRINT N'Rollback Jeux vidéo terminé.';
