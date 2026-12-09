-- ============================================================
-- 044: Seed Deposit Workflow for "Véhicules > Service de réparation"
-- Idempotent — checks existence before each INSERT
-- Steps: photos -> description -> price -> location -> contact
-- Remarque : pas d'étape details, pas de bouton IA (helperText vide)
-- ============================================================

DECLARE @menuId          INT;
DECLARE @parentCatId     INT;
DECLARE @srvCatId        INT;
DECLARE @workflowId      INT;
DECLARE @stepPhotosId    INT;
DECLARE @stepDescId      INT;
DECLARE @stepPriceId     INT;
DECLARE @stepLocationId  INT;
DECLARE @stepContactId   INT;

-- ── 1. Menu (Véhicules) ──────────────────────────────────────
SELECT @menuId = Id FROM Menus WHERE Name LIKE N'%hicule%';

IF @menuId IS NULL
BEGIN
    PRINT 'Menu Véhicules not found. Aborting.';
    RETURN;
END

-- ── 2. Catégorie parente Véhicules ───────────────────────────
SELECT @parentCatId = Id FROM Categories
WHERE MenuId = @menuId AND ParentCategoryId IS NULL AND Name LIKE N'%hicule%';

-- ── 3. Sous-catégorie Service de réparation ──────────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'service-reparation' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Service de réparation', 'service-reparation',
            1, 1, 22, 1, GETUTCDATE(), 0);
END
SELECT @srvCatId = Id FROM Categories WHERE Slug = 'service-reparation' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @srvCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@srvCatId, N'Dépôt Service de réparation',
            N'Workflow de dépôt pour la catégorie Service de réparation', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @srvCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Ajoutez des photos',
     N'Ajoutez jusqu''à 5 photos de votre service.', 'photos', 0, 1, GETUTCDATE()),
    (@workflowId, 2, N'Décrivez votre bien !',
     N'Décrivez votre service de réparation en détail.', 'description', 1, 1, GETUTCDATE()),
    (@workflowId, 3, N'Quel est votre prix ?',
     N'Indiquez le tarif de votre service.', 'price', 1, 1, GETUTCDATE()),
    (@workflowId, 4, N'Où se situe votre bien ?',
     N'Indiquez la localisation de votre atelier ou service.', 'location', 1, 1, GETUTCDATE()),
    (@workflowId, 5, N'Vos coordonnées',
     N'Vérifiez vos informations de contact avant publication.', 'contact', 1, 1, GETUTCDATE());
END

SELECT @stepPhotosId   = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'photos';
SELECT @stepDescId     = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'description';
SELECT @stepPriceId    = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'price';
SELECT @stepLocationId = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'location';
SELECT @stepContactId  = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'contact';

-- ── 6. Champs — Étape "Décrivez votre bien !" ────────────────
-- helperText vide sur annonce_description => bouton IA masqué
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepDescId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepDescId, 'description', N'Titre de l''annonce', 'text_counter',
     N'Ex: Réparation vélo toutes marques — Tunis', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre service : types de réparations, délais, garanties...', '', '', '', '',
     1, 2, 1, 4000, '', '', GETUTCDATE());
END

-- ── 7. Champs — Étape "Prix" ─────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepPriceId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepPriceId, 'price', N'Tarif à partir de', 'price_gauge',
     N'Ex: 30', '', '', 'TND', '',
     1, 1, 1, NULL, '', '', GETUTCDATE());
END

-- ── 8. Champs — Étape "Localisation" ─────────────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepLocationId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepLocationId, 'address', N'Adresse', 'address',
     N'Tapez votre adresse...', '', '', '', N'Indiquez l''adresse de votre atelier ou zone d''intervention.',
     1, 1, 1, NULL, '', '', GETUTCDATE());
END

-- ── 9. Champs — Étape "Contact" ──────────────────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepContactId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepContactId, 'email', N'Email', 'email', N'', '', '', '', '',
     1, 1, 1, NULL, '', '', GETUTCDATE()),
    (@stepContactId, 'phone', N'Téléphone', 'phone', N'', '', '', '', '',
     1, 2, 1, NULL, '', '', GETUTCDATE()),
    (@stepContactId, 'hidePhone', N'Masquer le numéro', 'toggle', '', '', 'false', '', '',
     0, 3, 1, NULL, '', '', GETUTCDATE());
END

PRINT N'Seed Service de réparation terminé. CategoryId=' + CAST(@srvCatId AS NVARCHAR)
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR);
