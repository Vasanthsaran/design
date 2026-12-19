-- Refresh descriptions of the replaced bundled covers while preserving custom descriptions.
UPDATE "ServiceMedia" media
SET alt = 'Electrical distribution board, wall switches, lighting and tools'
FROM "MediaAsset" asset
WHERE media."assetId" = asset.id
  AND asset."publicPath" IN ('/service-photos/electrical.webp', '/service-photos/premium-electrical.webp')
  AND media.alt IN ('Electrician fitting a wall switchboard', 'Reference image of ceiling lights and wall switches in a hallway', 'Modern electrical switches and pendant lighting');

UPDATE "ServiceMedia" media
SET alt = 'Bathroom basin, chrome tap, exposed drain pipes and plumbing tools'
FROM "MediaAsset" asset
WHERE media."assetId" = asset.id
  AND asset."publicPath" IN ('/service-photos/plumbing.webp', '/service-photos/premium-plumbing.webp')
  AND media.alt IN ('Reference image of supply lines and a drain trap below a sink', 'Contemporary bathroom basin with chrome tap');
