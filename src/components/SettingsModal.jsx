import React, { useState } from 'react';
import { X, RotateCcw, Save } from 'lucide-react';
import { api } from '../api';

export default function SettingsModal({ workspace, onClose, onRefresh }) {
  const { profile, settings } = workspace;
  const [prof, setProf] = useState({
    name: profile?.name || '',
    college: profile?.college || '',
    major: profile?.major || '',
    semester: profile?.semester || '',
    whatsapp_number: profile?.whatsapp_number || '',
    attendance_target: profile?.attendance_target || 75,
  });

  const [keys, setKeys] = useState({
    AI_PROVIDER: settings?.AI_PROVIDER?.preview || 'auto',
    GEMINI_API_KEY: '',
    OPENAI_API_KEY: '',
    AI_MODEL: settings?.AI_MODEL?.preview || '',
    WHATSAPP_VERIFY_TOKEN: settings?.WHATSAPP_VERIFY_TOKEN?.preview || 'studymate_verify_token',
    WHATSAPP_PHONE_NUMBER_ID: settings?.WHATSAPP_PHONE_NUMBER_ID?.preview || '',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_BUSINESS_NUMBER: settings?.WHATSAPP_BUSINESS_NUMBER?.preview || '+1 555 019 2026',
  });

  const [saving, setSaving] = useState(false);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateProfile(prof);
      await api.updateSettings(keys);
      await onRefresh();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setSaving(true);
    try {
      await api.resetDemo();
      await onRefresh();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Student Profile, AI &amp; WhatsApp Settings</h2>
            <p className="text-xs text-slate-500">
              StudyMate AI works out-of-the-box locally, or connect Gemini / OpenAI &amp; Meta WhatsApp Cloud API.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          <div>
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">Student Details</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                placeholder="Student Name"
                value={prof.name}
                onChange={(e) => setProf({ ...prof, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="College / University"
                value={prof.college}
                onChange={(e) => setProf({ ...prof, college: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Major / Degree"
                value={prof.major}
                onChange={(e) => setProf({ ...prof, major: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Semester"
                value={prof.semester}
                onChange={(e) => setProf({ ...prof, semester: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Your WhatsApp Number (e.g. +91 98765 43210)"
                value={prof.whatsapp_number}
                onChange={(e) => setProf({ ...prof, whatsapp_number: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="50"
                max="100"
                placeholder="Attendance Target %"
                value={prof.attendance_target}
                onChange={(e) => setProf({ ...prof, attendance_target: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              AI Provider (Optional — Built-in Local Agent runs when empty)
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={keys.AI_PROVIDER}
                onChange={(e) => setKeys({ ...keys, AI_PROVIDER: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="auto">Auto (Gemini/OpenAI if key set, else Local)</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI / Compatible</option>
                <option value="local">Built-in Local Agent Only</option>
              </select>
              <input
                placeholder="Model override (e.g. gemini-2.5-flash / gpt-4o-mini)"
                value={keys.AI_MODEL}
                onChange={(e) => setKeys({ ...keys, AI_MODEL: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder={
                  settings?.GEMINI_API_KEY?.configured
                    ? `Gemini Key (${settings.GEMINI_API_KEY.preview})`
                    : 'GEMINI_API_KEY (optional)'
                }
                value={keys.GEMINI_API_KEY}
                onChange={(e) => setKeys({ ...keys, GEMINI_API_KEY: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder={
                  settings?.OPENAI_API_KEY?.configured
                    ? `OpenAI Key (${settings.OPENAI_API_KEY.preview})`
                    : 'OPENAI_API_KEY (optional)'
                }
                value={keys.OPENAI_API_KEY}
                onChange={(e) => setKeys({ ...keys, OPENAI_API_KEY: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              Meta WhatsApp Cloud API Credentials (Optional)
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                placeholder="Verify Token (e.g. studymate_verify_token)"
                value={keys.WHATSAPP_VERIFY_TOKEN}
                onChange={(e) => setKeys({ ...keys, WHATSAPP_VERIFY_TOKEN: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="WhatsApp Phone Number ID"
                value={keys.WHATSAPP_PHONE_NUMBER_ID}
                onChange={(e) => setKeys({ ...keys, WHATSAPP_PHONE_NUMBER_ID: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder={
                  settings?.WHATSAPP_ACCESS_TOKEN?.configured
                    ? `Access Token (${settings.WHATSAPP_ACCESS_TOKEN.preview})`
                    : 'WHATSAPP_ACCESS_TOKEN'
                }
                value={keys.WHATSAPP_ACCESS_TOKEN}
                onChange={(e) => setKeys({ ...keys, WHATSAPP_ACCESS_TOKEN: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Bot Display Number (e.g. +1 555 019 2026)"
                value={keys.WHATSAPP_BUSINESS_NUMBER}
                onChange={(e) => setKeys({ ...keys, WHATSAPP_BUSINESS_NUMBER: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Save className="h-4 w-4" /> Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
