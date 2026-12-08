-- Ajoute "Neuf" en première option dans le champ condition de tous les workflows immobilier
UPDATE StepFields
SET Options = '[{"value":"neuf","label":"Neuf"},{"value":"tres_bon","label":"Tres bon etat"},{"value":"bon","label":"Bon etat"},{"value":"renove","label":"Renove"},{"value":"rafraichir","label":"A rafraichir"},{"value":"travaux","label":"Travaux a prevoir"},{"value":"autre","label":"Autre"}]'
WHERE FieldKey = 'condition'
  AND StepId IN (
    SELECT sf.StepId FROM StepFields sf
    INNER JOIN WorkflowSteps ws ON sf.StepId = ws.Id
    INNER JOIN Workflows w ON ws.WorkflowId = w.Id
    INNER JOIN Categories c ON w.CategoryId = c.Id
    WHERE c.MenuId = 1  -- Menu Immobilier
  );
