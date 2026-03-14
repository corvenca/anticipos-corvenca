'use client';

import { useState, useEffect } from 'react';
import { UserPlus, UserCog, Trash2, Edit, Loader2, X, CheckCircle, XCircle } from 'lucide-react';
import styles from './page.module.css';

export default function UsuariosPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  
  const [currentId, setCurrentId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  const initialFormState = {
    id: null,
    name: '',
    username: '',
    password: '',
    confirmPassword: '',
    role: 'CAJA',
    isActive: true
  };

  const [formData, setFormData] = useState(initialFormState);

  useEffect(() => {
    fetchUsers();
    fetch('/api/auth/session')
      .then(r => r.json())
      .then(d => { if (d.authenticated) setCurrentId(d.user.id); })
      .catch(()=>{});
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/users');
      if (res.ok) {
        const data = await res.json();
        setUsers(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({ 
      ...prev, 
      [name]: type === 'checkbox' ? checked : value 
    }));
  };

  const handleEdit = (user) => {
    setIsEditing(true);
    setFormData({
      id: user.id,
      name: user.name,
      username: user.username,
      password: '', // Leave blank when editing
      confirmPassword: '',
      role: user.role,
      isActive: user.isActive === 1
    });
    setError('');
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setFormData(initialFormState);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    
    if (!formData.name || !formData.username || !formData.role) {
      setError('Nombre Completo, Usuario y Rol son obligatorios.');
      return;
    }

    if (!isEditing && !formData.password) {
      setError('La contraseña es obligatoria para usuarios nuevos.');
      return;
    }

    if (formData.password && formData.password !== formData.confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const url = isEditing ? `/api/users/${formData.id}` : '/api/users';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al guardar usuario');

      fetchUsers();
      cancelEdit();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id, username) => {
    if (id === currentId) {
       alert("No puedes borrar tu usuario actual de sesión.");
       return;
    }
    if (!confirm(`¿Estás seguro de eliminar permanentemente al usuario "${username}"?`)) return;

    try {
      const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setUsers(users.filter(u => u.id !== id));
      } else {
        const errorData = await res.json();
        alert(errorData.message || 'Error al eliminar');
      }
    } catch (err) {
      console.error(err);
      alert('Error de conexión');
    }
  };

  if (loading) return <div className="p-8"><Loader2 className="animate-spin text-gray-500" /></div>;

  return (
    <div className={styles.container}>
      <div className={styles.topSection}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
           <h2 className={styles.sectionTitle}>
             {isEditing ? <Edit size={20} /> : <UserPlus size={20} />} 
             {isEditing ? ' Editar Usuario' : ' Crear Nuevo Usuario'}
           </h2>
           {isEditing && (
             <button type="button" onClick={cancelEdit} className={styles.btnCancel}>
                <X size={16} /> Cancelar Edición
             </button>
           )}
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className={styles.formGrid}>
            <div className={styles.formGroup}>
              <label>Nombre Completo</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                placeholder="Ej. Juan Pérez"
              />
            </div>
            <div className={styles.formGroup}>
              <label>Usuario (Login)</label>
              <input
                type="text"
                name="username"
                value={formData.username}
                onChange={handleInputChange}
                placeholder="Ej. jperez"
              />
            </div>
            <div className={styles.formGroup}>
              <label>Rol de Acceso</label>
              <select name="role" value={formData.role} onChange={handleInputChange}>
                <option value="ADMIN">ADMINISTRADOR (Acceso Total)</option>
                <option value="CAJA">CAJA (Operaciones y Productores)</option>
                <option value="CONSULTA">CONSULTA (Solo Lectura)</option>
              </select>
            </div>
            <div className={styles.formGroup}>
              <label>Estado del Usuario</label>
              <select name="isActive" value={formData.isActive} onChange={handleInputChange}>
                <option value={true}>ACTIVO</option>
                <option value={false}>INACTIVO (No puede Entrar)</option>
              </select>
            </div>
            <div className={styles.formGroup}>
              <label>{isEditing ? 'Nueva Contraseña (Opcional)' : 'Contraseña'}</label>
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                placeholder="Introducir Contraseña"
              />
            </div>
            <div className={styles.formGroup}>
              <label>Confirmar Contraseña</label>
              <input
                type="password"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleInputChange}
                placeholder="Repetir Contraseña"
              />
            </div>
          </div>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem'}}>
             {error ? <div className={styles.errorMsg}>{error}</div> : <div></div>}
             <button type="submit" className={styles.btnPrimary} disabled={submitting}>
                {submitting ? <Loader2 className="animate-spin" size={16} /> : (isEditing ? <CheckCircle size={16} /> : <UserPlus size={16} />)}
                {isEditing ? 'GUARDAR CAMBIOS' : 'REGISTRAR USUARIO'}
             </button>
          </div>
        </form>
      </div>

      <div className={styles.tableContainer}>
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-color)'}}>
           <h2 className={styles.sectionTitle} style={{ margin: 0 }}>
             <UserCog size={20} /> Personal Operativo Registrado
           </h2>
        </div>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Nombre Completo</th>
              <th>Usuario</th>
              <th>Rol / Permisos</th>
              <th>Estado</th>
              <th style={{ textAlign: 'center' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id}>
                <td>#{u.id}</td>
                <td style={{ fontWeight: 500 }}>{u.name}</td>
                <td>{u.username}</td>
                <td>
                  <span className={`${styles.roleBadge} ${styles[u.role.toLowerCase()]} `}>
                    {u.role}
                  </span>
                </td>
                <td>
                   {u.isActive === 1 ? (
                     <span className={styles.statusActive}><CheckCircle size={14} style={{ marginRight: '4px' }}/> Activo</span>
                   ) : (
                     <span className={styles.statusInactive}><XCircle size={14} style={{ marginRight: '4px' }}/> Inactivo</span>
                   )}
                </td>
                <td style={{ textAlign: 'center' }}>
                   <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                      <button 
                          className={styles.btnEdit} 
                          onClick={() => handleEdit(u)}
                          title="Editar Usuario"
                      >
                         <Edit size={18} />
                      </button>
                      {u.id !== currentId && (
                        <button 
                            className={styles.btnDelete} 
                            onClick={() => handleDelete(u.id, u.username)}
                            title="Eliminar del Sistema"
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                   </div>
                </td>
              </tr>
            ))}
            {users.length === 0 && (
               <tr><td colSpan="6" style={{textAlign: 'center', padding: '2rem'}}>Ningún usuario</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
