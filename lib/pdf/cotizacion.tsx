import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { fechaCorta, moneda } from "@/lib/fumi";
import { EMPRESA } from "./empresa";

const AZUL = "#007bff";
const GRIS = "#6c757d";
const BORDE = "#dee2e6";

const e = StyleSheet.create({
  pagina: { padding: 36, fontSize: 10, fontFamily: "Helvetica", color: "#212529" },
  encabezado: { flexDirection: "row", justifyContent: "space-between", marginBottom: 20 },
  logo: { width: 70 },
  empresa: { marginLeft: 12, justifyContent: "center" },
  empresaNombre: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  muted: { color: GRIS },
  titulo: { fontSize: 12, fontFamily: "Helvetica-Bold", color: AZUL, textAlign: "right" },
  caja: { flexDirection: "row", justifyContent: "space-between", marginBottom: 18 },
  bloque: { width: "48%", padding: 10, borderWidth: 1, borderColor: BORDE, borderRadius: 3 },
  etiqueta: { fontSize: 8, color: GRIS, textTransform: "uppercase", marginBottom: 3 },
  fila: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: BORDE, paddingVertical: 5 },
  filaCab: { backgroundColor: "#f4f6f9", fontFamily: "Helvetica-Bold" },
  cDesc: { width: "46%", paddingHorizontal: 4 },
  cCant: { width: "12%", textAlign: "right", paddingHorizontal: 4 },
  cPrecio: { width: "20%", textAlign: "right", paddingHorizontal: 4 },
  cImporte: { width: "22%", textAlign: "right", paddingHorizontal: 4 },
  totales: { alignSelf: "flex-end", width: "46%", marginTop: 12 },
  filaTotal: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  total: { fontSize: 13, fontFamily: "Helvetica-Bold", borderTopWidth: 1, borderTopColor: "#212529", paddingTop: 5, marginTop: 3 },
  notas: { marginTop: 18, padding: 10, borderWidth: 1, borderColor: BORDE, borderRadius: 3 },
  marca: {
    position: "absolute",
    top: 470,
    left: 90,
    fontSize: 80,
    color: "#dc3545",
    opacity: 0.15,
    transform: "rotate(-30deg)",
    fontFamily: "Helvetica-Bold",
  },
  pie: { position: "absolute", bottom: 28, left: 36, right: 36, textAlign: "center", fontSize: 8, color: GRIS },
});

export type DatosCotizacion = {
  id: number;
  numero: string | null;
  fecha: string;
  vencimiento: string;
  vigenciaDias: number;
  estado: string;
  notas: string | null;
  subtotal: number;
  impuestoPct: number;
  impuesto: number;
  total: number;
  cliente: { nombre: string; rnc: string | null; direccion: string | null };
  sede: string | null;
  solicitudId: number | null;
  lineas: { descripcion: string; cantidad: number; precio: number; importe: number }[];
};

export function CotizacionPDF({ datos, logo }: { datos: DatosCotizacion; logo: Buffer | null }) {
  const marca = datos.estado === "anulada" ? "ANULADA" : datos.estado === "borrador" ? "BORRADOR" : null;
  const contacto = [EMPRESA.rnc && `RNC ${EMPRESA.rnc}`, EMPRESA.direccion, EMPRESA.telefono, EMPRESA.email]
    .filter(Boolean)
    .join(" · ");

  return (
    <Document title={`Cotización ${datos.numero ?? datos.id}`} author={EMPRESA.nombre}>
      <Page size="A4" style={e.pagina}>
        <View style={e.encabezado}>
          <View style={{ flexDirection: "row" }}>
            {logo && <Image src={logo} style={e.logo} />}
            <View style={e.empresa}>
              <Text style={e.empresaNombre}>AGB CORPORATION SECURITY & SOLUTIONS</Text>
              <Text style={e.empresaNombre}>(CLEANERFUMI)</Text>
              <Text style={e.muted}>{EMPRESA.eslogan}</Text>
              {contacto ? <Text style={e.muted}>{contacto}</Text> : null}
            </View>
          </View>
          <View>
            <Text style={e.titulo}>COTIZACIÓN</Text>
            <Text style={{ textAlign: "right", fontFamily: "Helvetica-Bold" }}>{datos.numero ?? `#${datos.id}`}</Text>
            <Text style={{ textAlign: "right" }}>Fecha: {fechaCorta(datos.fecha)}</Text>
            <Text style={{ textAlign: "right", color: GRIS }}>
              Válida hasta: {fechaCorta(datos.vencimiento)} ({datos.vigenciaDias} días)
            </Text>
          </View>
        </View>

        <View style={e.caja}>
          <View style={e.bloque}>
            <Text style={e.etiqueta}>Cotizado a</Text>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>{datos.cliente.nombre}</Text>
            {datos.cliente.rnc ? <Text>RNC: {datos.cliente.rnc}</Text> : null}
            {datos.cliente.direccion ? <Text>{datos.cliente.direccion}</Text> : null}
          </View>
          <View style={e.bloque}>
            <Text style={e.etiqueta}>Servicio</Text>
            <Text>Ubicación: {datos.sede ?? "—"}</Text>
            {datos.solicitudId ? <Text>Solicitud #{datos.solicitudId}</Text> : null}
          </View>
        </View>

        <View style={[e.fila, e.filaCab]}>
          <Text style={e.cDesc}>Descripción</Text>
          <Text style={e.cCant}>Cant.</Text>
          <Text style={e.cPrecio}>Precio unit.</Text>
          <Text style={e.cImporte}>Importe</Text>
        </View>
        {datos.lineas.map((l, i) => (
          <View key={i} style={e.fila} wrap={false}>
            <Text style={e.cDesc}>{l.descripcion}</Text>
            <Text style={e.cCant}>{l.cantidad}</Text>
            <Text style={e.cPrecio}>{moneda(l.precio)}</Text>
            <Text style={e.cImporte}>{moneda(l.importe)}</Text>
          </View>
        ))}

        <View style={e.totales} wrap={false}>
          <View style={e.filaTotal}>
            <Text style={e.muted}>Subtotal</Text>
            <Text>{moneda(datos.subtotal)}</Text>
          </View>
          <View style={e.filaTotal}>
            <Text style={e.muted}>ITBIS ({datos.impuestoPct} %)</Text>
            <Text>{moneda(datos.impuesto)}</Text>
          </View>
          <View style={[e.filaTotal, e.total]}>
            <Text>Total</Text>
            <Text>{moneda(datos.total)}</Text>
          </View>
        </View>

        {datos.notas ? (
          <View style={e.notas} wrap={false}>
            <Text style={e.etiqueta}>Notas y condiciones</Text>
            <Text>{datos.notas}</Text>
          </View>
        ) : null}

        {marca && <Text style={e.marca}>{marca}</Text>}
        <Text style={e.pie} fixed>
          {EMPRESA.nombre} · {EMPRESA.web}
        </Text>
      </Page>
    </Document>
  );
}
