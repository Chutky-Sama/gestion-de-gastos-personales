# Neon Kakeibo v2.9.5 · Gestión Personal en Windows, Linux y Android

Sistema personal de gestión mensual de gastos e inversiones con estética **Cyber-Neon**, inspirado en las libretas tradicionales de finanzas del hogar de **Japón (*Kakeibo* 家計簿)**, **Corea (*Gagyebu* 가계부)** y **China (*Ji Zhang Ben* 记账本)**, adaptado a la realidad de pagos en paralelo (**Efectivo** y **Transferencia**) y múltiples monedas (**CUP**, **USD**, **MLC**, **EUR**, etc.).

> **Importante para Android al pasar a v2.9.5:** esta será una migración única de firma; no instales el APK nuevo encima de v2.9.3 o v2.9.4. En la app antigua abre **Historial y Respaldo → Respaldo JSON**, guarda el archivo fuera de la app y comprueba que se creó. Solo entonces desinstala la versión antigua, instala v2.9.5 e importa el JSON. **No desinstales antes de tener una copia verificada.** Desde v2.9.5, las próximas versiones conservarán la clave de firma permanente y podrán actualizarse normalmente. Consulta la [guía paso a paso de migración Android](docs/android-v2.9.5-signing-and-migration.md).

---

## Descarga Directa para Windows (Sin instalar nada)

No necesitas instalar Node.js, ni Python, ni abrir ninguna consola:

1. Descarga el archivo **`NeonKakeibo.exe`** desde la sección **[Releases](https://github.com/Chutky-Sama/gestion-de-gastos-personales/releases)** (o directamente de la raíz del repositorio, ~1.4 MB, todo integrado en un solo ejecutable sin dependencias externas).
2. Haz **doble clic en `NeonKakeibo.exe`**.
   > **Nota de Windows:** Como es un programa personal creado a medida (sin certificado comercial de Microsoft Store), la primera vez que lo abras puede aparecer el aviso azul *"Windows protegió su PC"*. Solo haz clic en **"Más información"** y luego en **"Ejecutar de todas formas"**.
3. ¡Listo! Se abrirá en su propia ventana oscura de escritorio. Si ya usabas una versión previa, tus datos anteriores se migran automáticamente sin perder nada.

### ¿Dónde se guardan tus registros desde el Día 1?
* **Automáticamente en tu PC:** Todos tus meses, monedas, salarios, inversiones y movimientos se guardan al instante en:
  `C:\Users\<TuUsuario>\AppData\Local\NeonKakeibo\kakeibo-store.json` (con respaldo automático `.bak.json`).
* **Modo Portable (USB):** Si creas una carpeta llamada `datos_portables` justo al lado de `NeonKakeibo.exe`, el programa guardará todos tus datos dentro de esa carpeta para que puedas llevarlo en una memoria USB.
* Dentro de **Historial y Respaldo** tienes:
  * **Salva Automática Programada en Segundo Plano (`--silent-backup`):** Elige frecuencia (*semanal, mensual o diaria*), hora, carpeta/partición/USB de destino y rotación de copias. Se ejecuta sola mediante el **Programador de Tareas de Windows** sin abrir ninguna ventana ni consumir RAM, y si la PC estaba apagada ese día, crea la salva pendiente apenas enciendas Windows.
  * Botón **"Abrir carpeta de datos"** y exportación manual directa a **Excel (`.CSV`)** o respaldo **`.JSON`**.

---

## Funcionalidades Principales

* **Control en Paralelo: Efectivo y Transferencia**:
  * Configura tu salario e inicio de mes separando cuánto recibes en **Efectivo** y cuánto por **Transferencia**.
  * Registra cada gasto, ingreso o aporte a inversión indicando si fue en **Efectivo** o **Transferencia**.
  * **Pasar Efectivo ⇄ Transferencia con Comisión en `%` o `$`:** Registra extracciones o cambios entre transferencia y efectivo calculando automáticamente el porcentaje de comisión (`%`) o monto fijo y mostrando al instante cuánto sale, cuánto se descuenta y cuánto recibes neto.
  * **Columnas en paralelo en el Libro Diario:** Visualiza renglón por renglón tu **Saldo Efectivo**, **Saldo Transferencia** y **Total General**.
  * **Ajuste directo (`+` / `-` / Monto exacto)** independiente para Efectivo o Transferencia.
* **Gastos del Hogar con Cuadrícula Visual Estilo *"Mis Gastos"*:**
  * Cuadrícula circular de íconos rápidos (`Compras`, `Alimentos`, `Teléfono`, `Entretenimiento`, `Educación`, `Belleza`, `Deportes`, `Social`, `Transporte`, `Ropa`, `Auto`, `Bebidas`, `Cigarrillos`, `Electrónica`, `Viajes`, `Salud`, `Mascotas`, `Reparaciones`, `Vivienda`, `Hogar`, `Regalos`, `Donaciones`, `Lotería`, `Snacks`, `Hijos`, `Verduras`, `Frutas`, servicios y botón **`+ Ajustes`** para crear categorías propias) tanto al asignar sobres como al registrar gastos diarios.
* **Calendario Desplegable Extendido y Selector Multi-Año / Mes:**
  * Navega desde la barra superior abriendo la cuadrícula completa de días del mes (con ingresos/gastos diarios y filtro por día con 1 clic) o el selector de **12 meses y múltiples años**.
* **Arquitectura Visual Limpia con Barra Lateral Moderna (`v2.5.0`):**
  * **Menú Lateral Agrupado por Secciones:** Navegación fija y ordenada en *Operación Mensual* (`Libro Diario`, `Sobres del Mes`), *Compromisos y Patrimonio* (`Deudas y Préstamos`, `Inversiones`) y *Análisis y Herramientas* (`Informes y Gráficos`, `Cambio de Divisas`, `Historial y Respaldo`), eliminando la saturación de tarjetas repetidas entre pestañas.
  * **Cabecera Contextual con Saldos Vivos:** Consulta y cuadra en 1 clic tu **Efectivo**, **Transferencia** y **Total** desde cualquier sección sin ocupar media pantalla, con estética **Refined Soft Dark** (contraste suave sin destellos agresivos ni etiquetas repetitivas) y paneles secundarios desplegables bajo demanda.
* **Deudas y Préstamos con Cálculo de Intereses (`v2.6.0` · *Lo que debo / Lo que me deben*):**
  * Separa claramente tus **Compromisos por Pagar** (*Lo que Debo*), **Préstamos por Cobrar** (*Lo que Me Deben*) y **Cuentas Saldadas** en cada moneda (`CUP`, `USD`, `MLC`, etc.).
  * **Soporte Completo de Intereses:** Elige entre *Sin interés*, *Interés fijo sobre el total* (`%` o monto fijo `$`), *Interés mensual simple* (`%` al mes) o *Interés mensual compuesto*, más cargos manuales de interés o mora.
  * **Desglose Capital vs. Intereses:** Separa cuánto de cada abono cubre intereses y cuánto reduce el capital real (o cuánto es ganancia por intereses en tus préstamos por cobrar), alertándote si tu cuota mensual no alcanza a cubrir el interés generado.
* **Arrastre Automático de Saldos y Tutorial de Inicio (`v2.9.2`–`v2.9.5`):**
  * Al cambiar tus movimientos, el saldo de cierre se actualiza automáticamente como saldo inicial del mes siguiente, separado entre **Efectivo** y **Transferencia**. Puedes desactivar el arrastre por mes para fijar un saldo manual.
  * El tutorial guiado en español se simplificó a **27 paradas** sobre configuración, Libro Diario, presupuesto, módulos, informes y respaldos. Se puede omitir, navegar con las flechas y volver a abrir desde el menú lateral.
  * En Android, **Guardar JSON en el teléfono** abre el selector del sistema para elegir una ubicación disponible; la libreta automática sigue protegida en el espacio privado de la app. La migración de firma a v2.9.5 requiere una exportación JSON y reinstalación única; las actualizaciones posteriores conservarán los datos.
* **Motor de 10 Temas Visuales y Brújula `50 / 30 / 20` (`v2.9.0`):**
  * **10 Temas Visuales (`Neon` predeterminado):** Cambia al instante entre *Neon Kakeibo*, *Clásico Claro (Papel)*, *Clásico Oscuro (Carbón)*, *Oscuro/Claro Mixto (Ejecutivo)*, *Catppuccin Mocha*, *Catppuccin Latte*, *Dracula*, *Nord*, *Tokyo Night* y *Gruvbox Dark*.
  * **Brújula Regla `50 / 30 / 20`:** Guía flexible de *Necesidades · Deseos · Ahorro + Inversiones* adaptada a ingresos variables cada mes, con botón para sumar o excluir el saldo acumulado anterior y selector desplegable de porcentajes (`50/30/20`, `60/20/20`, `70/20/10` o personalizados) y tratamiento de deudas.
  * **Reabastecimiento de Volumen Variable y Ventas por Transferencia / Mixtas:** Recompra lotes por costo unitario o costo total del bulto (con calculadora de cajas/paquetes y multi-moneda), cobra ventas en **Efectivo**, **Transferencia** o **Mixto** con precios/recargos diferenciados por transferencia, e **Informes** actualizados con todos los módulos.
* **Pago Mixto y Fichas Rápidas Cotidianas (`v2.8.0` · `Libro Diario`):**
  * **Pago Mixto (`Efectivo + Transferencia` a la vez):** Registra en una sola operación compras o cobros pagados una parte en Efectivo y el resto por Transferencia, reflejando ambos canales con precisión matemática.
  * **Fichas Rápidas de Gastos Frecuentes (`1 clic`):** Guarda accesos directos (*Pasaje, Pan, Merienda, Recarga*) para autorrellenar concepto, apartado, categoría y vía en un toque.
  * **Avisos Automáticos de Vencimiento al Abrir:** Barra discreta que te avisa si ya llegó la fecha de un Pago Fijo pendiente o si una Deuda / Cobro está próxima a vencer o vencida.
* **Pagos Fijos del Mes en 1 Clic y Asistente de Inicio de Mes (`v2.7.0`):**
  * Configura plantillas de compromisos recurrentes (*Electricidad, Internet, Teléfono, Alquiler, Agua*) y págalos individualmente o en lote con **1 clic** cada mes sin volver a escribirlos.
  * **Asistente de Inicio de Mes:** Detecta meses recién abiertos con el saldo arrastrado listo para registrar salario o ajustar el presupuesto mensual al instante.
* **Metas de Ahorro / Alcancías con Propósito (`v2.7.0`):**
  * Crea alcancías separadas por objetivo (*Fondo de Emergencia, Comprar Moto, Viaje, Reparaciones*) con fecha deseada, cálculo automático de ahorro mensual sugerido y vínculo opcional al `Libro Diario`.
* **Inversiones con Desglose de Compra-Venta Multi-Moneda y Reabastecimiento (`v2.6.0`–`v2.8.0`):**
  * **Modo Compra-Venta de Productos (`merchandise`):** Registra uno o varios productos indicando qué compras, **en qué moneda decides comprarlo** (`USD`, `CUP`, `MLC`, `EUR`...), cantidad, costo unitario, gastos extra prorrateados (envío/transporte) y **precios de venta previstos en una o múltiples monedas**, además de botón **`+ Reabastecer`** para comprar nuevos lotes de mercancía sumando stock y recalculando costo ponderado sin perder historial.
  * **Simulador Instantáneo y Control de Stock:** Calcula al momento el costo real por unidad, margen de ganancia (`$` y `%`), unidades necesarias para recuperar la inversión, stock disponible en vivo, mermas y cobros reales en una o varias monedas con acreditación opcional al `Libro Diario` de la moneda cobrada.
  * Mantiene también el modo **Ahorro / Capital General** con niveles de riesgo, liquidez, ganancias, retiros y tope de pérdida.
* **Centro de Informes, Detector de Fugas e Impresión PDF (`v2.7.0` · 100% Offline):**
  * **Diagnóstico Inteligente de Fugas y Ritmo Diario:** Detecta excesos en comisiones de transferencia, gastos hormiga (*Gusto + Imprevisto*), sobres excedidos, saltos mensuales por categoría y autonomía de saldo en días.
  * **Imprimir / Guardar PDF del Mes** y **Buscador Global Multi-Mes y Multi-Moneda** en *Historial y Respaldo* para localizar cuánto gastaste o cobraste de cualquier concepto desde el Día 1.
  * Gráficos interactivos en tiempo real: **Anillo / Pastel (Donut)**, **Curva Diaria de Saldos**, **Barras Comparativas**, **División por Canal (`Efectivo` vs `Transferencia`)** y **Comparativa Histórica Multimes**.
  * **Paleta coherente (`v2.9.3`):** colores diferenciados para categorías, series con colores semánticos estables y leyendas que coinciden con los gráficos, adaptadas al tema visual.
* **Ventanas Emergentes Protegidas:** Ningún modal se cierra al hacer clic accidental fuera de él, evitando perder cambios sin guardar.
* **Monedas de Cuba y Multimoneda en Paralelo (`CUP`, `USD`, `MLC`, `EUR`...)**:
  * Incluye **Peso Cubano (`CUP`)**, **Dólar Estadounidense (`USD`)**, **`MLC`**, **Euro (`EUR`)** y monedas internacionales adicionales.
  * Cambia con 1 clic en la barra superior entre tu libreta en **`CUP`** y tu libreta en **`USD`** (u otras monedas habilitadas) sin mezclar saldos.
* **Pestaña de Cambio de Monedas en Base `CUP` (100% Local · Sin Internet)**:
  * **Pizarra Manual de Tasas:** Ingresa tú mismo a cuánto está cada moneda en **`CUP`** cuando lo necesites, con opción de diferenciar **Tasa en Efectivo** y **Tasa por Transferencia**, más historial local de variaciones.
  * **Patrimonio Total Consolidado en `CUP` (y ref. `USD`):** Suma en tiempo real todas tus libretas activas valoradas en tu moneda nativa `CUP`.
  * **Calculadora Bidireccional + Cambio Real entre Libretas:** Convierte cualquier par de monedas y, si hiciste un cambio real, descuenta de una libreta y acredita en la otra en un solo clic.
  * **Comparador Rápido Callejero:** Compara al instante si te conviene pagar un precio pedido en `CUP` o el precio equivalente pedido en divisa (`USD` / `MLC` / `EUR`).
* **Sello Personal Integrado:** Ícono personalizado multi-resolución incrustado en `NeonKakeibo.exe`, ventana de aplicación y cabecera.
* **Protección Anti-Borrado: Demo y Reinicio de Un Solo Uso**:
  * Los datos de prueba **Demo** son estrictamente de **un solo uso**.
  * La opción para **reiniciar / limpiar** el programa existe **únicamente una sola vez para salir de la Demo**. En cuanto pasas al uso real (o ingresas tus propios datos), el botón de reinicio queda **desactivado y oculto permanentemente** para que jamás puedas borrar tus registros reales por accidente.
* **División Mensual por Sobres (`袋分け家計簿`)**:
  1. **Gastos del Hogar** · 2. **Deudas** · 3. **Manutenciones (si hay)** · 4. **Inversiones definibles** · 5. **Dinero de Bolsillo (`お小遣い · 용돈`)**.

---

## Desarrollo / Compilación desde código fuente (Opcional)

```bash
npm install
npm run dev        # Modo desarrollo local
npm run build:exe  # Recompilar NeonKakeibo.exe
```
