-- ============================================================
-- 043: Seed Deposit Workflow for "Véhicules > Équipements Vélos"
-- Idempotent — checks existence before each INSERT
-- Steps: details -> description -> price -> photos -> location -> contact
-- ============================================================

DECLARE @menuId            INT;
DECLARE @parentCatId       INT;
DECLARE @eqvCatId          INT;
DECLARE @workflowId        INT;
DECLARE @stepDetailsId     INT;
DECLARE @stepDescId        INT;
DECLARE @stepPriceId       INT;
DECLARE @stepPhotosId      INT;
DECLARE @stepLocationId    INT;
DECLARE @stepContactId     INT;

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

-- ── 3. Sous-catégorie Équipements Vélos ──────────────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'equipements-velos' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Équipements Vélos', 'equipements-velos',
            1, 1, 21, 1, GETUTCDATE(), 0);
END
SELECT @eqvCatId = Id FROM Categories WHERE Slug = 'equipements-velos' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @eqvCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@eqvCatId, N'Dépôt Équipements Vélos',
            N'Workflow de dépôt pour la catégorie Équipements Vélos', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @eqvCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Dites-nous en plus',
     N'Renseignez les caractéristiques de votre équipement vélo.', 'details', 1, 1, GETUTCDATE()),
    (@workflowId, 2, N'Décrivez votre bien !',
     N'Une bonne description augmente vos chances de vendre rapidement.', 'description', 1, 1, GETUTCDATE()),
    (@workflowId, 3, N'Quel est votre prix ?',
     N'Indiquez le prix de vente.', 'price', 1, 1, GETUTCDATE()),
    (@workflowId, 4, N'Ajoutez des photos',
     N'Ajoutez jusqu''à 5 photos de votre équipement.', 'photos', 0, 1, GETUTCDATE()),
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
    -- Univers
    (@stepDetailsId, 'eqvUnivers', N'Univers', 'select', N'Choisissez',
     N'[{"value":"femme","label":"Femme"},{"value":"homme","label":"Homme"},{"value":"enfant","label":"Enfant"},{"value":"mixte","label":"Mixte"}]',
     '', '', '', 1, 1, 1, NULL, '', '', GETUTCDATE()),

    -- Produit
    (@stepDetailsId, 'eqvProduit', N'Produit', 'select', N'Choisissez',
     N'[{"value":"antivol","label":"Antivol"},{"value":"bequille","label":"Béquille"},{"value":"bidon_porte_bidon","label":"Bidon et porte-bidon"},{"value":"casque","label":"Casque"},{"value":"compteur_gps","label":"Compteur et GPS vélo"},{"value":"eclairage","label":"Éclairage"},{"value":"gants","label":"Gants de cyclisme"},{"value":"garde_boue","label":"Garde-boue"},{"value":"guidon","label":"Guidon"},{"value":"housse_transport","label":"Housse de transport"},{"value":"lunettes_masque","label":"Lunettes et masque"},{"value":"objets_reflechissants","label":"Objets réfléchissants"},{"value":"outils_kit","label":"Outils et Kit de réparation"},{"value":"pompe","label":"Pompe à vélo"},{"value":"porte_bagages","label":"Porte-bagages et panier"},{"value":"racks_porte_velo","label":"Racks et porte-vélo"},{"value":"roues_chambres","label":"Roues et chambres à air"},{"value":"sacoche_bagagerie","label":"Sacoche et bagagerie"},{"value":"selle","label":"Selle"},{"value":"vetements_velo","label":"Vêtements vélo"},{"value":"autre","label":"Autre"}]',
     '', '', '', 1, 2, 1, NULL, '', '', GETUTCDATE()),

    -- Marque
    (@stepDetailsId, 'eqvMarque', N'Marque', 'select', N'Choisissez',
     N'[{"value":"bh","label":"BH"},{"value":"bianchi","label":"Bianchi"},{"value":"bmc","label":"BMC"},{"value":"brompton","label":"Brompton"},{"value":"cannondale","label":"Cannondale"},{"value":"canyon","label":"Canyon"},{"value":"cervelo","label":"Cervélo"},{"value":"cube","label":"Cube"},{"value":"decathlon_btwin","label":"Decathlon / Btwin"},{"value":"elops","label":"Elops"},{"value":"focus","label":"Focus"},{"value":"gazelle","label":"Gazelle"},{"value":"giant","label":"Giant"},{"value":"gitane","label":"Gitane"},{"value":"haibike","label":"Haibike"},{"value":"kalkhoff","label":"Kalkhoff"},{"value":"lapierre","label":"Lapierre"},{"value":"look","label":"Look"},{"value":"mc_sunn","label":"MC (Monocycle) ou Sunn"},{"value":"merida","label":"Merida"},{"value":"moustache","label":"Moustache"},{"value":"nakamura","label":"Nakamura"},{"value":"orbea","label":"Orbea"},{"value":"peugeot_cycles","label":"Peugeot Cycles"},{"value":"raleigh","label":"Raleigh"},{"value":"riverside","label":"Riverside"},{"value":"rockrider","label":"Rockrider"},{"value":"scott","label":"Scott"},{"value":"specialized","label":"Specialized"},{"value":"trek","label":"Trek"},{"value":"triban","label":"Triban"},{"value":"van_rysel","label":"Van Rysel"},{"value":"sans_marque","label":"Sans marque"},{"value":"autre","label":"Autre"}]',
     '', '', '', 0, 3, 1, NULL, '', '', GETUTCDATE()),

    -- Taille
    (@stepDetailsId, 'eqvTaille', N'Taille', 'select', N'Choisissez',
     N'[{"value":"xs","label":"XS"},{"value":"s","label":"S"},{"value":"m","label":"M"},{"value":"l","label":"L"},{"value":"xl","label":"XL"}]',
     '', '', '', 0, 4, 1, NULL, '', '', GETUTCDATE()),

    -- État (helperText = 'condition_guide' pour afficher le lien Guide des états)
    (@stepDetailsId, 'eqvCondition', N'État', 'select', N'Choisissez',
     N'[{"value":"neuf","label":"État neuf"},{"value":"tres_bon","label":"Très bon état"},{"value":"bon","label":"Bon état"},{"value":"satisfaisant","label":"État satisfaisant"},{"value":"pieces","label":"Pour pièces"}]',
     '', '', 'condition_guide', 1, 5, 1, NULL, '', '', GETUTCDATE());
END

-- ── 7. Champs — Étape "Décrivez votre bien !" ────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepDescId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepDescId, 'description', N'Titre de l''annonce', 'text_counter',
     N'Ex: Casque vélo Specialized taille M', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre équipement : état, taille, marque, raison de la vente...', '', '', '', 'ai_enabled',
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
     N'Ex: 50', '', '', 'TND', '',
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

PRINT N'Seed Équipements Vélos terminé. CategoryId=' + CAST(@eqvCatId AS NVARCHAR)
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR);
