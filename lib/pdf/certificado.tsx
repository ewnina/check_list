import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { FilaCertificado } from "@/lib/certificado";
import { EMPRESA } from "./empresa";

const BORDE = "#212529";

const e = StyleSheet.create({
  pagina: { padding: 28, fontSize: 9, fontFamily: "Helvetica", color: "#000" },
  marco: { borderWidth: 1, borderColor: BORDE },
  cabecera: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 6, borderBottomWidth: 1, borderColor: BORDE },
  logo: { width: 64, height: 52, objectFit: "contain" },
  sello: { width: 56, height: 56, objectFit: "contain" },
  empresa: { flex: 1, alignItems: "center" },
  empresaTexto: { fontFamily: "Helvetica-Bold", fontSize: 11, textAlign: "center" },
  titulo: { fontFamily: "Helvetica-Bold", fontSize: 9.5, textAlign: "center", padding: 3, borderBottomWidth: 1, borderColor: BORDE },
  intro: { padding: 4 },
  datos: { paddingHorizontal: 4, paddingBottom: 8, fontFamily: "Helvetica-Bold" },
  tabla: { borderTopWidth: 1, borderColor: BORDE },
  fila: { flexDirection: "row" },
  cab: { fontFamily: "Helvetica-Bold", textAlign: "center", justifyContent: "center", padding: 4, borderRightWidth: 1, borderColor: BORDE },
  celda: { padding: 4, borderRightWidth: 1, borderTopWidth: 1, borderColor: BORDE, justifyContent: "center" },
  centrado: { textAlign: "center" },
  negrita: { fontFamily: "Helvetica-Bold" },
  firmaTexto: { fontSize: 7.5, textAlign: "center" },
  firmaImagen: { height: 46, objectFit: "contain", marginTop: 4 },
  pie: { position: "absolute", bottom: 14, left: 28, right: 28, textAlign: "center", fontSize: 7.5, color: "#6c757d" },
});

const A = { area: "15%", mes: "9%", frec: "13%", plagas: "10%", producto: "20%", antidoto: "11%", prestador: "12%", receptor: "10%" };
const IZQUIERDA = "78%";

function Lineas({ items, vacio = "—" }: { items: string[]; vacio?: string }) {
  if (!items.length) return <Text style={e.centrado}>{vacio}</Text>;
  return (
    <>
      {items.map((t) => (
        <Text key={t} style={e.centrado}>{t}</Text>
      ))}
    </>
  );
}

export function CertificadoPDF({
  cliente,
  filas,
  sede,
  receptor,
  fechaCertificado,
  logo,
  sello,
  firmaPrestador,
  firmaReceptor,
}: {
  cliente: { nombre: string; direccion: string; telefono: string };
  filas: FilaCertificado[];
  sede: string;
  receptor: string | null;
  fechaCertificado: string;
  logo: Buffer | null;
  sello: Buffer | null;
  firmaPrestador: Buffer | null;
  firmaReceptor: Buffer | null;
}) {
  return (
    <Document title={`Certificado y ficha técnica - ${cliente.nombre}`} author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={e.pagina}>
        <View style={e.marco}>
          <View style={e.cabecera}>
            {logo ? <Image src={logo} style={e.logo} /> : <View style={e.logo} />}
            <View style={e.empresa}>
              <Text style={e.empresaTexto}>{EMPRESA.razonSocial}</Text>
              <Text style={e.empresaTexto}>Registro sant. Salud pública {EMPRESA.registroSanitario}</Text>
              <Text style={e.empresaTexto}>Cel. {EMPRESA.telefono}</Text>
            </View>
            {sello ? <Image src={sello} style={e.sello} /> : <View style={e.sello} />}
          </View>

          <Text style={e.titulo}>CERTIFICADO Y FICHA TÉCNICA DE SERVICIOS DE CONTROL INTEGRADO DE PLAGAS</Text>

          <Text style={e.intro}>
            Por medio de la presente Certificamos haber realizado las labores de control de plagas cumpliendo los protocolos de
            seguridad y salud en el cliente suscrito:
          </Text>
          <View style={e.datos}>
            <Text>Cliente: {cliente.nombre}{sede ? ` — ${sede}` : ""}</Text>
            <Text>Dirección: {cliente.direccion || "—"}</Text>
            <Text>Contacto: {cliente.telefono || "—"}</Text>
          </View>

          <View style={e.tabla}>
            <View style={e.fila}>
              <Text style={[e.cab, { width: A.area }]}>ÁREA</Text>
              <Text style={[e.cab, { width: A.mes }]}>MES</Text>
              <Text style={[e.cab, { width: A.frec }]}>FRECUENCIA / FECHA DE APLICACIÓN</Text>
              <Text style={[e.cab, { width: A.plagas }]}>PLAGAS</Text>
              <Text style={[e.cab, { width: A.producto }]}>PRODUCTO INSECTICIDA / RATICIDA</Text>
              <Text style={[e.cab, { width: A.antidoto }]}>ANTÍDOTO</Text>
              <Text style={[e.cab, { width: A.prestador }]}>PRESTADOR SERVICIO</Text>
              <Text style={[e.cab, { width: A.receptor, borderRightWidth: 0 }]}>RECEPTOR SERVICIO</Text>
            </View>

            <View style={[e.fila, { minHeight: 190 }]}>
              <View style={{ width: IZQUIERDA }}>
                {filas.map((f, i) => (
                  <View key={i} style={e.fila} wrap={false}>
                    <View style={[e.celda, { width: `${(parseFloat(A.area) / 78) * 100}%` }]}>
                      <Text style={e.negrita}>{f.ubicacion}:</Text>
                      {f.areas.map((a) => (
                        <Text key={a}>{a}</Text>
                      ))}
                    </View>
                    <View style={[e.celda, { width: `${(parseFloat(A.mes) / 78) * 100}%` }]}>
                      <Text style={e.centrado}>{f.mes}</Text>
                    </View>
                    <View style={[e.celda, { width: `${(parseFloat(A.frec) / 78) * 100}%` }]}>
                      <Text style={e.centrado}>{f.frecuencia}</Text>
                      {f.fechas.map((d) => (
                        <Text key={d} style={e.centrado}>{d}</Text>
                      ))}
                    </View>
                    <View style={[e.celda, { width: `${(parseFloat(A.plagas) / 78) * 100}%` }]}>
                      <Lineas items={f.plagas} />
                    </View>
                    <View style={[e.celda, { width: `${(parseFloat(A.producto) / 78) * 100}%` }]}>
                      <Lineas items={f.productos} />
                    </View>
                    <View style={[e.celda, { width: `${(parseFloat(A.antidoto) / 78) * 100}%` }]}>
                      <Lineas items={f.antidotos} />
                    </View>
                  </View>
                ))}
              </View>

              <View style={[e.celda, { width: A.prestador, alignItems: "center", justifyContent: "flex-start" }]}>
                <Text style={e.firmaTexto}>FIRMA RESPONSABLE</Text>
                {firmaPrestador && <Image src={firmaPrestador} style={[e.firmaImagen, { width: "90%" }]} />}
                {sello && <Image src={sello} style={[e.sello, { marginTop: 8 }]} />}
              </View>
              <View style={[e.celda, { width: A.receptor, borderRightWidth: 0, alignItems: "center", justifyContent: "flex-start" }]}>
                <Text style={e.firmaTexto}>FIRMA RESPONSABLE</Text>
                {firmaReceptor && <Image src={firmaReceptor} style={[e.firmaImagen, { width: "90%" }]} />}
                {receptor ? <Text style={[e.firmaTexto, { marginTop: 4 }]}>{receptor}</Text> : null}
              </View>
            </View>
          </View>
        </View>

        <Text style={e.pie}>
          {EMPRESA.nombre} · RNC {EMPRESA.rnc} · {EMPRESA.web} · Fecha del certificado: {fechaCertificado}
        </Text>
      </Page>
    </Document>
  );
}
