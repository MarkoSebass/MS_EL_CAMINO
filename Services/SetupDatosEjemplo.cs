using System.Globalization;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Services;

/// <summary>
/// Datos del setup que no viven en la base de datos:
/// las zonas del cuarto y, mientras no haya registros, una torre y periféricos de ejemplo.
/// </summary>
/// <summary>Cómo encontrar el logo de una marca y la foto de una pieza de ejemplo.</summary>
public sealed record SetupRecursos(Func<string, string?> Logo, Func<string, string?> Imagen);

public static class SetupDatosEjemplo
{
    private static SetupSpecViewModel[] Specs(params (string Etiqueta, string Valor)[] specs) =>
        specs.Select(spec => new SetupSpecViewModel(spec.Etiqueta, spec.Valor)).ToArray();

    private static SetupPiezaViewModel Pieza(string id, string area, string slot, string icono, string marca, string logo, string modelo,
        decimal precio, int consumo, string fecha, SetupSpecViewModel[] specs, string historia, SetupRecursos recursos) => new()
    {
        Id = id,
        Area = area,
        Slot = slot,
        Icono = icono,
        Marca = marca,
        LogoUrl = recursos.Logo(logo),
        ImagenUrl = recursos.Imagen(id),
        Modelo = modelo,
        Precio = precio,
        ConsumoW = consumo,
        FechaCompra = DateOnly.ParseExact(fecha, "yyyy-MM-dd", CultureInfo.InvariantCulture),
        Part3d = id,
        Specs = specs,
        Historia = historia
    };

    public static IReadOnlyList<SetupPiezaViewModel> Torre(SetupRecursos recursos) =>
    [
        Pieza("cpu", SetupAreas.Torre, "Procesador", "bi-cpu", "AMD", "amd", "Ryzen 7 7800X3D", 1690, 120, "2025-03-14",
            Specs(("Núcleos / hilos", "8 / 16"), ("Frecuencia", "4.2 – 5.0 GHz"), ("Caché L3", "96 MB 3D V-Cache"), ("Socket", "AM5")),
            "El salto a AM5. La caché 3D marcó la diferencia en los juegos que más horas me acompañan.", recursos),
        Pieza("gpu", SetupAreas.Torre, "Tarjeta gráfica", "bi-gpu-card", "NVIDIA", "nvidia", "GeForce RTX 4070 SUPER", 2799, 220, "2024-11-02",
            Specs(("VRAM", "12 GB GDDR6X"), ("Ensambladora", "MSI Ventus 3X"), ("Conector", "16-pin 12VHPWR"), ("Objetivo", "1440p alto")),
            "La pieza que más esperé. Llegó para que el monitor de 165 Hz por fin tuviera sentido.", recursos),
        Pieza("mobo", SetupAreas.Torre, "Placa madre", "bi-motherboard", "ASUS", "rog", "ROG Strix B650-A Gaming WiFi", 1050, 45, "2025-03-14",
            Specs(("Chipset", "AMD B650"), ("Formato", "ATX"), ("Ranuras M.2", "3 (PCIe 4.0)"), ("Red", "Wi-Fi 6E · 2.5 GbE")),
            "Blanca y sobria, con Wi-Fi integrado para no depender del cable en el cuarto.", recursos),
        Pieza("ram", SetupAreas.Torre, "Memoria RAM", "bi-memory", "Corsair", "corsair", "Vengeance RGB 32 GB (2×16)", 480, 10, "2025-03-14",
            Specs(("Tipo", "DDR5 · 6000 MT/s"), ("Latencia", "CL30"), ("Perfil", "AMD EXPO"), ("Iluminación", "RGB")),
            "El punto dulce de DDR5 para AM5: rápida, estable y con un toque de luz.", recursos),
        Pieza("ssd", SetupAreas.Torre, "Almacenamiento", "bi-device-ssd", "Kingston", "kingston", "KC3000 2 TB NVMe", 520, 8, "2025-03-14",
            Specs(("Interfaz", "PCIe 4.0 ×4"), ("Lectura", "7000 MB/s"), ("Uso", "Sistema y juegos"), ("Disipador", "Placa madre")),
            "Toda la biblioteca a un par de segundos de distancia.", recursos),
        Pieza("cooler", SetupAreas.Torre, "Refrigeración", "bi-fan", "DeepCool", "deepcool", "AK620 Digital", 330, 5, "2025-03-20",
            Specs(("Tipo", "Aire · doble torre"), ("Ventiladores", "2 × 120 mm"), ("Pantalla", "Temperatura en vivo"), ("TDP soportado", "260 W")),
            "Aire antes que líquido: silencioso, sin mantenimiento y con la temperatura siempre a la vista.", recursos),
        Pieza("psu", SetupAreas.Torre, "Fuente de poder", "bi-plug", "Corsair", "corsair", "RM850e", 520, 0, "2024-11-02",
            Specs(("Potencia", "850 W"), ("Certificación", "80 PLUS Gold"), ("Modular", "Total"), ("ATX", "3.0 · PCIe 5.0")),
            "Margen de sobra para la gráfica actual y para la siguiente.", recursos),
        Pieza("case", SetupAreas.Torre, "Gabinete", "bi-pc", "NZXT", "nzxt", "H5 Flow", 390, 6, "2025-03-14",
            Specs(("Formato", "Media torre ATX"), ("Panel", "Vidrio templado"), ("Ventiladores", "4 × 120 mm"), ("Flujo", "Frontal perforado")),
            "Vidrio lateral para ver el camino por dentro y frente perforado para que respire.", recursos)
    ];

    public static IReadOnlyList<SetupPiezaViewModel> Perifericos(SetupRecursos recursos) =>
    [
        Pieza("monitor-main", SetupAreas.Perifericos, "Monitor principal", "bi-display", "LG", "lg", "UltraGear 27GR75Q", 1199, 0, "2024-06-20",
            Specs(("Panel", "27\" IPS · 165 Hz"), ("Resolución", "2560 × 1440"), ("Respuesta", "1 ms GtG")),
            "El primer salto a 1440p y alta frecuencia. Ya no hay vuelta atrás.", recursos),
        Pieza("monitor-side", SetupAreas.Perifericos, "Monitor secundario", "bi-window-sidebar", "Samsung", "samsung", "S24 Essential", 480, 0, "2022-02-10",
            Specs(("Panel", "24\" IPS · 75 Hz"), ("Resolución", "1920 × 1080"), ("Uso", "Guías, chat y música")),
            "Fue el principal. Hoy acompaña de lado con guías, Discord y la música.", recursos),
        Pieza("keyboard", SetupAreas.Perifericos, "Teclado", "bi-keyboard", "Logitech", "logitech", "G Pro X TKL", 690, 0, "2024-12-24",
            Specs(("Switches", "GX Brown táctil"), ("Formato", "TKL"), ("Conexión", "Lightspeed / BT")),
            "Sin teclado numérico para dejarle espacio al mouse.", recursos),
        Pieza("mouse", SetupAreas.Perifericos, "Mouse", "bi-mouse", "Logitech", "logitech", "G502 X Plus", 520, 0, "2024-12-24",
            Specs(("Sensor", "HERO 25K"), ("Conexión", "Lightspeed"), ("Peso", "106 g")),
            "El clásico de siempre, ahora sin cable.", recursos),
        Pieza("mousepad", SetupAreas.Perifericos, "Mousepad", "bi-square", "SteelSeries", "steelseries", "QcK Heavy XXL", 160, 0, "2023-08-05",
            Specs(("Tamaño", "900 × 400 mm"), ("Grosor", "6 mm")),
            "Cubre todo el escritorio y lo protege.", recursos),
        Pieza("headset", SetupAreas.Perifericos, "Audífonos", "bi-headphones", "HyperX", "hyperx", "Cloud II Wireless", 450, 0, "2023-12-20",
            Specs(("Audio", "7.1 virtual"), ("Batería", "30 h"), ("Conexión", "2.4 GHz")),
            "Cómodos para sesiones largas, incluso de noche.", recursos),
        Pieza("mic", SetupAreas.Perifericos, "Micrófono", "bi-mic", "HyperX", "hyperx", "QuadCast S", 560, 0, "2024-03-10",
            Specs(("Patrones", "4 polares"), ("Conexión", "USB-C"), ("Montaje", "Brazo articulado")),
            "Para las partidas con amigos y, algún día, para grabar.", recursos),
        Pieza("speakers", SetupAreas.Perifericos, "Parlantes", "bi-speaker", "Logitech", "logitech", "Z407", 330, 0, "2022-07-15",
            Specs(("Potencia", "80 W pico"), ("Subwoofer", "Sí"), ("Conexión", "BT / 3.5 mm / USB")),
            "Para cuando no quiero aislarme con los audífonos.", recursos),
        Pieza("webcam", SetupAreas.Perifericos, "Cámara", "bi-webcam", "Logitech", "logitech", "C920s", 260, 0, "2021-09-01",
            Specs(("Resolución", "1080p 30 fps"), ("Privacidad", "Tapa física")),
            "Llegó con las clases virtuales y se quedó.", recursos)
    ];

    /// <summary>Zonas del cuarto. Part3d enlaza cada zona con su elemento de la escena 3D.</summary>
    public static readonly IReadOnlyList<SetupZonaViewModel> Zonas =
    [
        new()
        {
            Id = "desk", Nombre = "Escritorio", Icono = "bi-easel2", Part3d = "desk",
            Items = [new("Escritorio recto", "170 × 70 cm · tablero negro mate", true), new("Brazo para monitor", "Doble, a gas", false), new("Bandeja de cables", "Bajo el tablero", true)]
        },
        new()
        {
            Id = "chair", Nombre = "Silla y ergonomía", Icono = "bi-person-arms-up", Part3d = "chair",
            Items = [new("Silla ergonómica", "Soporte lumbar y apoyabrazos 3D", true), new("Reposapiés", "Inclinación regulable", false)]
        },
        new()
        {
            Id = "light", Nombre = "Iluminación", Icono = "bi-lightbulb", Part3d = "led",
            Items = [new("Tira LED tras el escritorio", "Ámbar cálido · 2 m", true), new("Lámpara de escritorio", "Luz neutra regulable", true), new("Barra de luz para monitor", "Sin reflejos en pantalla", false)]
        },
        new()
        {
            Id = "power", Nombre = "Energía", Icono = "bi-plug", Part3d = "ups",
            Items = [new("UPS 1000 VA", "≈ 10 min de respaldo", true), new("Regleta con supresor", "6 tomas · 2 USB", true)]
        },
        new()
        {
            Id = "network", Nombre = "Red", Icono = "bi-router", Part3d = "router",
            Items = [new("Router Wi-Fi 6", "En el estante", true), new("Cable Cat 6 a la torre", "Menor latencia que Wi-Fi", false)]
        },
        new()
        {
            Id = "ambient", Nombre = "Ambiente", Icono = "bi-flower1", Part3d = "shelf",
            Items = [new("Estante de colección", "Juegos físicos y figuras", true), new("Planta", "Junto a la ventana", true), new("Paneles acústicos", "Para el micrófono", false)]
        }
    ];
}
