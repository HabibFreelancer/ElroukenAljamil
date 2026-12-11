-- ============================================================
-- 047: Seed Deposit Workflow for "Matériel professionnel > Poids lourds"
-- Idempotent — checks existence before each INSERT
-- Steps: details -> description -> price -> photos -> location -> contact
-- ============================================================

DECLARE @menuId            INT;
DECLARE @parentCatId       INT;
DECLARE @plCatId           INT;
DECLARE @workflowId        INT;
DECLARE @stepDetailsId     INT;
DECLARE @stepDescId        INT;
DECLARE @stepPriceId       INT;
DECLARE @stepPhotosId      INT;
DECLARE @stepLocationId    INT;
DECLARE @stepContactId     INT;

-- ── 1. Menu ──────────────────────────────────────────────────
SELECT @menuId = Id FROM Menus WHERE Slug = 'materiel-professionnel';

IF @menuId IS NULL
BEGIN
    PRINT 'Menu Matériel professionnel not found. Aborting.';
    RETURN;
END

-- ── 2. Catégorie parente ─────────────────────────────────────
SELECT @parentCatId = Id FROM Categories
WHERE Slug = 'materiel-professionnel' AND ParentCategoryId IS NULL;

-- ── 3. Sous-catégorie Poids lourds ───────────────────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'materiel-professionnel/poids-lourds' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Poids lourds', 'poids-lourds',
            1, 1, 4, 1, GETUTCDATE(), 0);
END
SELECT @plCatId = Id FROM Categories WHERE Slug = 'materiel-professionnel/poids-lourds' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @plCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@plCatId, N'Dépôt Poids lourds',
            N'Workflow de dépôt pour la catégorie Poids lourds', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @plCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Dites-nous en plus',
     N'Renseignez les caractéristiques de votre poids lourd.', 'details', 1, 1, GETUTCDATE()),
    (@workflowId, 2, N'Décrivez votre bien !',
     N'Une bonne description augmente vos chances de vendre rapidement.', 'description', 1, 1, GETUTCDATE()),
    (@workflowId, 3, N'Quel est votre prix ?',
     N'Indiquez le prix de vente.', 'price', 1, 1, GETUTCDATE()),
    (@workflowId, 4, N'Ajoutez des photos',
     N'Ajoutez jusqu''à 10 photos de votre véhicule.', 'photos', 0, 1, GETUTCDATE()),
    (@workflowId, 5, N'Où se situe votre bien ?',
     N'Indiquez la localisation pour être trouvé facilement.', 'location', 1, 1, GETUTCDATE()),
    (@workflowId, 6, N'Vos coordonnées',
     N'Vérifiez vos informations de contact avant publication.', 'contact', 1, 1, GETUTCDATE());
END

SELECT @stepDetailsId  = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'details';
SELECT @stepDescId     = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'description';
SELECT @stepPriceId    = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'price';
SELECT @stepPhotosId   = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'photos';
SELECT @stepLocationId = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'location';
SELECT @stepContactId  = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'contact';

-- ── 6. Champs — Étape "Dites-nous en plus" ───────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepDetailsId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepDetailsId, 'plType', N'Type de véhicule', 'select', N'Sélectionnez un type',
     N'[{"value":"camion","label":"Camion"},{"value":"bus","label":"Bus"},{"value":"tracteur_routier","label":"Tracteur routier"},{"value":"remorque","label":"Remorque"},{"value":"semi_remorque","label":"Semi remorque"},{"value":"piece_accessoire","label":"Pièce détachée & accessoire"},{"value":"autres","label":"Autres"}]',
     '', '', '', 1, 1, 1, NULL, '', '', GETUTCDATE());
END

-- ── 7. Champs — Étape "Décrivez votre bien !" (pas d'IA) ─────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepDescId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepDescId, 'description', N'Titre de l''annonce', 'text_counter',
     N'Ex: Camion Renault T 480 2020', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre véhicule : état, kilométrage, marque, raison de la vente...', '', '', '', '',
     1, 2, 1, 4000, '', '', GETUTCDATE());
END

-- ── 8. Champs — Étape "Prix" ─────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepPriceId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepPriceId, 'price', N'Votre prix de vente', 'price_gauge',
     N'Ex: 80000', '', '', 'TND', '',
     1, 1, 1, NULL, '', '', GETUTCDATE());
END

-- ── 9. Champs — Étape "Localisation" ─────────────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepLocationId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepLocationId, 'address', N'Adresse', 'address',
     N'Tapez votre adresse...', '', '', '', N'Complétez votre adresse pour être trouvé facilement.',
     1, 1, 1, NULL, '', '', GETUTCDATE());
END

-- ── 10. Champs — Étape "Contact" ─────────────────────────────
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

PRINT N'Seed Poids lourds terminé. CategoryId=' + CAST(@plCatId AS NVARCHAR)
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR);
