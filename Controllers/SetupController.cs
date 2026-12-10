using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MS_EL_CAMINO.Controllers;

/// <summary>
/// Página "Mi Setup PC": componentes de la torre, periféricos, la estación del cuarto,
/// el visor 3D y los espacios reservados para los reportes BI.
/// Fase de diseño: la vista se alimenta con datos de ejemplo definidos en wwwroot/js/setup.js.
/// </summary>
[Authorize]
[ApiExplorerSettings(IgnoreApi = true)]
public class SetupController : Controller
{
    [HttpGet]
    public IActionResult Index()
    {
        return View();
    }
}
