const STORAGE_KEYS = Object.freeze({ CARRITO: "tbs:carrito", FILTROS: "tbs:filtros", CHECKOUT: "tbs:checkout" });

const storage = {
  get(key, fallback){ try{ const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }catch{ return fallback; } },
  set(key, value){ try{ localStorage.setItem(key, JSON.stringify(value)); }catch{} },
  remove(key){ localStorage.removeItem(key); }
};

/** @typedef {{id:string,nombre:string,categoria:'dulce'|'salado'|'agridulce',precio:number,stock:number,imagen?:string}} Producto */
/** @typedef {{id:string,nombre:string,precio:number,cantidad:number}} ItemCarrito */

let catalogo = /** @type {Producto[]} */([]);

const state = {
  filtros: storage.get(STORAGE_KEYS.FILTROS, { q: "", categoria: "", orden: "relevancia" }),
  carrito: storage.get(STORAGE_KEYS.CARRITO, /** @type {ItemCarrito[]} */([])),
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const listaProductosEl = $("#listaProductos");
const contadorResultadosEl = $("#contadorResultados");
const estadoCatalogoEl = $("#estadoCatalogo");

const formFiltros = $("#formFiltros");
const inputQ = $("#q");
const selectCategoria = $("#categoria");
const selectOrden = $("#orden");
const btnLimpiar = $("#btnLimpiar");

const carritoListaEl = $("#carritoLista");
const carritoVacioEl = $("#carritoVacio");
const subtotalEl = $("#subtotal");
const descuentoEl = $("#descuento");
const totalEl = $("#total");
const cartCountEl = $("#cartCount");
const btnVaciar = $("#btnVaciar");
const btnGuardarCarrito = $("#btnGuardarCarrito");

const formCheckout = $("#formCheckout");
const checkoutEstado = $("#checkoutEstado");

function filtrarYOrdenar(productos, filtros){
  let res = productos.filter(p => {
    const matchText = filtros.q.trim() === "" || p.nombre.toLowerCase().includes(filtros.q.toLowerCase());
    const matchCat = !filtros.categoria || p.categoria === filtros.categoria;
    return matchText && matchCat;
  });
  if(filtros.orden === "precio-asc") res.sort((a,b)=> a.precio - b.precio);
  else if(filtros.orden === "precio-desc") res.sort((a,b)=> b.precio - a.precio);
  return res;
}

function renderCatalogo(){
  const filtrados = filtrarYOrdenar(catalogo, state.filtros);
  contadorResultadosEl.textContent = String(filtrados.length);
  listaProductosEl.innerHTML = "";
  estadoCatalogoEl.textContent = filtrados.length ? "" : "No se encontraron productos para tu búsqueda.";
  const frag = document.createDocumentFragment();
  for(const p of filtrados){
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `
      ${p.imagen ? `<img src="${p.imagen}" alt="${p.nombre}" loading="lazy">` : ""}
      <span class="kicker">${p.categoria.toUpperCase()}</span>
      <h3>${p.nombre}</h3>
      <div class="price">$${p.precio.toLocaleString("es-AR")}</div>
      <div class="actions">
        <button class="btn" data-action="add" data-id="${p.id}">Agregar</button>
        <small class="kicker">Stock: ${p.stock}</small>
      </div>
    `;
    frag.appendChild(card);
  }
  listaProductosEl.appendChild(frag);
}

async function cargarCatalogo(){
  try{
    const resp = await fetch("./data/products.json");
    if(!resp.ok) throw new Error("No se pudo cargar el catálogo");
    catalogo = await resp.json();
  }catch(err){
    estadoCatalogoEl.textContent = "Error cargando catálogo.";
    console.error(err);
  }finally{
    renderCatalogo();
  }
}

function addToCart(p){
  const existente = state.carrito.find(i => i.id === p.id);

  if(existente){
    if(existente.cantidad >= p.stock){
      showAlert(`Solo quedan ${p.stock} unidades de ${p.nombre}.`, "error");
      return;
    }
    existente.cantidad++;
  } 
  else {
    if(p.stock <= 0){
      showAlert(`No hay stock disponible de ${p.nombre}.`, "error");
      return;
    }
    state.carrito.push({ id:p.id, nombre:p.nombre, precio:p.precio, cantidad:1 });
  }

  persistCarrito();
  renderCarrito();

  showAlert(`${p.nombre} agregado al carrito`, "ok");
}


function updateQty(id, cantidad){
  const item = state.carrito.find(i => i.id === id);
  if(!item) return;

  const producto = catalogo.find(p => p.id === id);
  if(!producto) return;

  if(cantidad > producto.stock){
    showAlert(`No podés superar el stock disponible (${producto.stock}).`, "error");
    item.cantidad = producto.stock;
  } else {
    item.cantidad = Math.max(1, cantidad|0);
  }

  persistCarrito();
  renderCarrito();
}



function removeItem(id){ state.carrito = state.carrito.filter(i => i.id !== id); persistCarrito(); renderCarrito(); }
function vaciarCarrito(){ state.carrito = []; persistCarrito(); renderCarrito(); }
function persistCarrito(){ storage.set(STORAGE_KEYS.CARRITO, state.carrito); }

function calcularResumen(){
  const subtotal = state.carrito.reduce((acc,i)=> acc + i.precio * i.cantidad, 0);
  const descuento = subtotal >= 20000 ? Math.round(subtotal * 0.10) : 0;
  return { subtotal, descuento, total: subtotal - descuento };
}

function showAlert(msg, tipo = "error") {
  const box = document.getElementById("globalAlert");
  box.textContent = msg;

  box.className = `estado ${tipo}`;
  
  box.style.display = "block";

  setTimeout(() => {
    box.style.display = "none";
  }, 2500);
}


function renderCarrito(){
  carritoListaEl.innerHTML = "";
  carritoVacioEl.style.display = state.carrito.length ? "none" : "block";
  cartCountEl.textContent = String(state.carrito.length);
  const frag = document.createDocumentFragment();
  for(const i of state.carrito){
    const li = document.createElement("li");
    li.className = "item";
    li.innerHTML = `
      <div><div><strong>${i.nombre}</strong></div><small class="kicker">ID: ${i.id}</small></div>
      <div class="price">$${i.precio.toLocaleString("es-AR")}</div>
      <div class="qty"><label for="qty-${i.id}" class="kicker">Cant.</label>
        <input id="qty-${i.id}" type="number" min="1" max="99" value="${i.cantidad}" data-action="qty" data-id="${i.id}" />
      </div>
      <div class="actions"><button class="btn btn-ghost" data-action="remove" data-id="${i.id}">Eliminar</button></div>
    `;
    frag.appendChild(li);
  }
  carritoListaEl.appendChild(frag);
  const { subtotal, descuento, total } = calcularResumen();
  subtotalEl.textContent = `$${subtotal.toLocaleString("es-AR")}`;
  descuentoEl.textContent = `$${descuento.toLocaleString("es-AR")}`;
  totalEl.textContent = `$${total.toLocaleString("es-AR")}`;
}

listaProductosEl.addEventListener("click", (ev) => {
  const btn = ev.target.closest("button[data-action='add']");
  if(!btn) return;
  const id = btn.getAttribute("data-id");
  const p = catalogo.find(x => x.id === id);
  if(p) addToCart(p);
});

carritoListaEl.addEventListener("click", (ev) => {
  const btn = ev.target.closest("button[data-action='remove']");
  if(btn){ removeItem(btn.getAttribute("data-id")); }
});

carritoListaEl.addEventListener("change", (ev) => {
  const input = ev.target.closest("input[data-action='qty']");
  if(input){ updateQty(input.getAttribute("data-id"), Number(input.value)); }
});

formFiltros.addEventListener("submit", (ev) => {
  ev.preventDefault();
  state.filtros.q = inputQ.value.trim();
  state.filtros.categoria = selectCategoria.value;
  state.filtros.orden = selectOrden.value;
  storage.set(STORAGE_KEYS.FILTROS, state.filtros);
  renderCatalogo();
});

btnLimpiar.addEventListener("click", () => {
  state.filtros = { q:"", categoria:"", orden:"relevancia" };
  inputQ.value = ""; selectCategoria.value = ""; selectOrden.value = "relevancia";
  storage.set(STORAGE_KEYS.FILTROS, state.filtros);
  renderCatalogo();
});

btnVaciar.addEventListener("click", vaciarCarrito);
btnGuardarCarrito.addEventListener("click", () => {
  persistCarrito();
  const node = document.createElement("div");
  node.className = "estado ok"; node.textContent = "Carrito guardado en este navegador ✔";
  btnGuardarCarrito.insertAdjacentElement("afterend", node);
  setTimeout(()=>node.remove(), 2000);
});

formCheckout.addEventListener("submit", (ev) => {
  ev.preventDefault(); checkoutEstado.textContent = "";
  const data = new FormData(formCheckout);
  const payload = {
    nombre: String(data.get("nombre")||"").trim(),
    sucursal: String(data.get("sucursal")||""),
    metodo: String(data.get("metodo")||""),
    observaciones: String(data.get("observaciones")||"").trim(),
    items: state.carrito, totales: calcularResumen(), fecha: new Date().toISOString()
  };
  const setError = (name, msg) => { const small = document.querySelector(`[data-error-for="${name}"]`); if(small){ small.textContent = msg || ""; } };
  let ok = true; setError("nombre",""); setError("sucursal",""); setError("metodo","");
  if(!payload.nombre){ setError("nombre","Ingresá tu nombre"); ok=false; }
  if(!payload.sucursal){ setError("sucursal","Seleccioná sucursal"); ok=false; }
  if(!payload.metodo){ setError("metodo","Seleccioná método de pago"); ok=false; }
  if(state.carrito.length===0){ checkoutEstado.className="estado error"; checkoutEstado.textContent="Tu carrito está vacío."; ok=false; }
  if(!ok) return;
  storage.set(STORAGE_KEYS.CHECKOUT, payload);
  checkoutEstado.className="estado ok";
  checkoutEstado.innerHTML = `Pedido confirmado ✔ — Gracias, <strong>${payload.nombre}</strong>.<br/>Retirá en <strong>${payload.sucursal}</strong>. Método: <strong>${payload.metodo}</strong>.<br/>Total: <strong>$${payload.totales.total.toLocaleString("es-AR")}</strong>`;
  vaciarCarrito(); formCheckout.reset();
});

function hydrateUIFromState(){ inputQ.value = state.filtros.q ?? ""; selectCategoria.value = state.filtros.categoria ?? ""; selectOrden.value = state.filtros.orden ?? "relevancia"; renderCarrito(); }

document.addEventListener("DOMContentLoaded", async () => { hydrateUIFromState(); await cargarCatalogo(); });
