# Android: migración de firma para v2.9.5

## Para quien usa la app en el teléfono

Las APK estables anteriores se firmaron con certificados distintos. Android no permite instalar una APK firmada de forma diferente encima de la app existente, así que v2.9.5 requiere **una migración única**. Las instalaciones de v2.9.3 y v2.9.4 deben seguir estos pasos:

1. **No desinstales la app todavía.** Abre la versión que tienes y entra en **Historial y Respaldo → Respaldo JSON**.
2. En el menú Android, guarda el archivo en una ubicación externa a Neon Kakeibo, por ejemplo **Descargas**, **Archivos** o un proveedor de nube. Comprueba que el archivo existe y no está vacío; conserva otra copia si puedes.
3. Cuando v2.9.5 esté publicada y la copia esté comprobada, desinstala la app anterior e instala v2.9.5 desde la release oficial.
4. En v2.9.5, abre **Historial y Respaldo → Importar Respaldo**, busca el JSON y confirma que aparecen tus datos.
5. Conserva el JSON hasta comprobar que todo está completo. Las actualizaciones posteriores a v2.9.5 usarán la misma clave permanente y se instalarán normalmente.

La libreta automática se encuentra en el almacenamiento privado de la app. Android puede borrarlo al desinstalarla; por eso el paso de exportación es obligatorio. **Nunca desinstales primero esperando recuperar los datos después.**

## Para configurar la clave permanente de futuras releases

Esta clave nueva no puede actualizar la instalación antigua sin la migración anterior. Sí garantiza que v2.9.5 y todas las releases futuras usen el mismo certificado.

### 1. Crear la keystore en un PC con Java

En Windows, abre PowerShell y ejecuta:

```powershell
keytool -genkeypair -v `
  -keystore "$HOME\Documents\neon-kakeibo-release.jks" `
  -storetype JKS `
  -alias neon-kakeibo-release `
  -keyalg RSA -keysize 2048 -validity 10000
```

`keytool` preguntará una contraseña para la keystore y algunos datos del certificado. Usa una contraseña fuerte y guárdala en un gestor de contraseñas. Cuando pregunte la contraseña de la clave `neon-kakeibo-release`, puedes pulsar **Enter** para usar la misma contraseña de la keystore; así los dos secretos de contraseña tendrán el mismo valor.

Haz una copia de seguridad de `neon-kakeibo-release.jks` en un lugar seguro y privado. Si pierdes esa keystore, no se podrán firmar actualizaciones compatibles con v2.9.5. **No la subas al repositorio ni la envíes por chat.**

### 2. Codificar la keystore para GitHub Actions

En la misma ventana de PowerShell, copia su contenido Base64 al portapapeles:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Documents\neon-kakeibo-release.jks")) | Set-Clipboard
```

### 3. Crear cuatro secretos del repositorio

En GitHub, abre **Settings → Secrets and variables → Actions → Repository secrets → New repository secret**. Crea estos cuatro secretos, uno por uno:

| Name | Secret |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Pega el texto Base64 que copiaste al portapapeles |
| `ANDROID_KEYSTORE_PASSWORD` | La contraseña de la keystore |
| `ANDROID_KEY_ALIAS` | `neon-kakeibo-release` |
| `ANDROID_KEY_PASSWORD` | La contraseña de la clave; si pulsaste Enter en el paso anterior, es la misma de la keystore |

GitHub no vuelve a mostrar los valores después de guardarlos. No pegues esos valores en el chat ni los incluyas en un commit. El flujo de publicación valida que la APK use el certificado de esta keystore antes de crear la release.
