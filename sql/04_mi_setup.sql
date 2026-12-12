-- ======================================================================
-- MI SETUP: torre y periféricos con su foto
-- Base: PostgreSQL (Supabase)
--
-- Antes de ejecutar:
--   1. Cambia 'admin' (abajo, en "usuario_setup") por tu usu_lg si usas otro usuario.
--   2. Las fotos apuntan a /images/setup/<pieza>.webp (carpeta wwwroot/images/setup).
--      Puedes reemplazar cada imagen_url por un enlace http(s) completo,
--      por ejemplo la URL pública del bucket "dispositivos" de Supabase.
--
-- Se puede ejecutar más de una vez: no duplica piezas ni categorías.
-- ======================================================================

BEGIN;

-- ----------------------------------------------------------------------
-- 1. Categorías de periféricos (solo se crean las que falten)
-- ----------------------------------------------------------------------
INSERT INTO categoria (nombre, descripcion)
SELECT c.nombre, c.descripcion
FROM (VALUES
    ('Monitor',    'Pantallas del escritorio'),
    ('Teclado',    'Teclados'),
    ('Mouse',      'Mouse y mousepads'),
    ('Audífonos',  'Audífonos y headsets'),
    ('Micrófono',  'Micrófonos'),
    ('Parlantes',  'Parlantes y altavoces'),
    ('Cámara',     'Cámaras web')
) AS c(nombre, descripcion)
WHERE NOT EXISTS (
    SELECT 1 FROM categoria ca WHERE LOWER(ca.nombre) = LOWER(c.nombre)
);

-- ----------------------------------------------------------------------
-- 2. Componentes de la torre
-- ----------------------------------------------------------------------
WITH usuario_setup AS (
    SELECT id_usuario FROM usuario WHERE LOWER(usu_lg) = LOWER('admin')
)
INSERT INTO componente (id_usuario, tipo_componente, marca, modelo, precio, fecha_compra, imagen_url, estado)
SELECT u.id_usuario, v.tipo, v.marca, v.modelo, v.precio, v.fecha::date, v.imagen, 'Nuevo'
FROM usuario_setup u
CROSS JOIN (VALUES
    ('Procesador',      'AMD',      'Ryzen 7 7800X3D',              1690.00, '2025-03-14', '/images/setup/cpu.webp'),
    ('Tarjeta gráfica', 'NVIDIA',   'GeForce RTX 4070 SUPER',       2799.00, '2024-11-02', '/images/setup/gpu.webp'),
    ('Placa madre',     'ASUS',     'ROG Strix B650-A Gaming WiFi', 1050.00, '2025-03-14', '/images/setup/mobo.webp'),
    ('Memoria RAM',     'Corsair',  'Vengeance RGB 32 GB (2x16)',    480.00, '2025-03-14', '/images/setup/ram.webp'),
    ('Almacenamiento',  'Kingston', 'KC3000 2 TB NVMe',              520.00, '2025-03-14', '/images/setup/ssd.webp'),
    ('Refrigeración',   'DeepCool', 'AK620 Digital',                 330.00, '2025-03-20', '/images/setup/cooler.webp'),
    ('Fuente de poder', 'Corsair',  'RM850e',                        520.00, '2024-11-02', '/images/setup/psu.webp'),
    ('Gabinete',        'NZXT',     'H5 Flow',                       390.00, '2025-03-14', '/images/setup/case.webp')
) AS v(tipo, marca, modelo, precio, fecha, imagen)
WHERE NOT EXISTS (
    SELECT 1 FROM componente co
    WHERE co.id_usuario = u.id_usuario AND LOWER(co.modelo) = LOWER(v.modelo)
);

-- ----------------------------------------------------------------------
-- 3. Periféricos (entran a la colección)
-- ----------------------------------------------------------------------
WITH usuario_setup AS (
    SELECT id_usuario FROM usuario WHERE LOWER(usu_lg) = LOWER('admin')
)
INSERT INTO dispositivo (id_usuario, id_categoria, marca, modelo, precio, fecha_compra, estado, imagen_url, estado_coleccion)
SELECT u.id_usuario, ca.id_categoria, v.marca, v.modelo, v.precio, v.fecha::date, 'Nuevo', v.imagen, 'COLECCION'
FROM usuario_setup u
CROSS JOIN (VALUES
    ('Monitor',   'LG',          'UltraGear 27GR75Q',  1199.00, '2024-06-20', '/images/setup/monitor-main.webp'),
    ('Monitor',   'Samsung',     'S24 Essential',       480.00, '2022-02-10', '/images/setup/monitor-side.webp'),
    ('Teclado',   'Logitech',    'G Pro X TKL',         690.00, '2024-12-24', '/images/setup/keyboard.webp'),
    ('Mouse',     'Logitech',    'G502 X Plus',         520.00, '2024-12-24', '/images/setup/mouse.webp'),
    ('Mouse',     'SteelSeries', 'QcK Heavy XXL Mousepad', 160.00, '2023-08-05', '/images/setup/mousepad.webp'),
    ('Audífonos', 'HyperX',      'Cloud II Wireless',   450.00, '2023-12-20', '/images/setup/headset.webp'),
    ('Micrófono', 'HyperX',      'QuadCast S',          560.00, '2024-03-10', '/images/setup/mic.webp'),
    ('Parlantes', 'Logitech',    'Z407',                330.00, '2022-07-15', '/images/setup/speakers.webp'),
    ('Cámara',    'Logitech',    'C920s',               260.00, '2021-09-01', '/images/setup/webcam.webp')
) AS v(categoria, marca, modelo, precio, fecha, imagen)
JOIN LATERAL (
    SELECT id_categoria FROM categoria
    WHERE LOWER(nombre) = LOWER(v.categoria)
    ORDER BY id_categoria
    LIMIT 1
) ca ON TRUE
WHERE NOT EXISTS (
    SELECT 1 FROM dispositivo d
    WHERE d.id_usuario = u.id_usuario AND LOWER(d.modelo) = LOWER(v.modelo)
);

COMMIT;

-- ----------------------------------------------------------------------
-- 4. Revisión
-- ----------------------------------------------------------------------
SELECT 'componente' AS tabla, tipo_componente AS tipo, marca, modelo, precio, imagen_url
FROM componente
WHERE id_usuario = (SELECT id_usuario FROM usuario WHERE LOWER(usu_lg) = LOWER('admin'))
UNION ALL
SELECT 'dispositivo', ca.nombre, d.marca, d.modelo, d.precio, d.imagen_url
FROM dispositivo d
JOIN categoria ca ON ca.id_categoria = d.id_categoria
WHERE d.id_usuario = (SELECT id_usuario FROM usuario WHERE LOWER(usu_lg) = LOWER('admin'))
ORDER BY 1, 2;

-- ----------------------------------------------------------------------
-- Para cambiar la foto de una pieza más adelante:
-- UPDATE componente  SET imagen_url = 'https://...' WHERE modelo = 'GeForce RTX 4070 SUPER';
-- UPDATE dispositivo SET imagen_url = 'https://...' WHERE modelo = 'UltraGear 27GR75Q';
-- ----------------------------------------------------------------------
