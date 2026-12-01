import streamlit as st
import streamlit.components.v1 as components


PAGES = "https://leoledesma4646.github.io/prototipos-tesis/"
APPS = {
    "DDMRP": ("ddmrp/#demostracion", "Abastecimiento de harina con dos rutas de reposición y cuatro silos."),
    "Gemelo digital": ("gemelo-digital/", "Monitoreo y reproducción de señales del motor del ventilador."),
}

st.set_page_config(page_title="Prototipos de tesis", layout="wide")
st.title("Prototipos de tesis")
app = st.radio("Aplicación", list(APPS), horizontal=True)
route, description = APPS[app]
url = PAGES + route

st.caption(f"{description} Las demostraciones usan datos sintéticos.")
st.link_button("Abrir en ventana completa", url)
components.iframe(url, height=970, scrolling=True)
