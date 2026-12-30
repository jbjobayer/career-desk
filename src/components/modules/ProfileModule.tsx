import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Textarea } from '../ui/Input';
import { Avatar } from '../ui/Avatar';
import { SampleNotice } from '../ui/SampleNotice';

export function ProfileModule() {
  const { t, data, updateData } = useApp();
  const [form, setForm] = useState(data.profile);
  const [newSkill, setNewSkill] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm(data.profile);
  }, [data.profile]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateData((prev) => ({
      ...prev,
      profile: {
        ...form,
        origin: 'user',
      },
    }));
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const addSkill = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const cleaned = newSkill.trim();
    if (!cleaned || form.skills.includes(cleaned)) return;
    setForm({ ...form, skills: [...form.skills, cleaned] });
    setNewSkill('');
  };

  const removeSkill = (skill: string) => {
    setForm({ ...form, skills: form.skills.filter((s) => s !== skill) });
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="profile"
        title={t.modules.profile.title}
        subtitle={t.modules.profile.subtitle}
      />

      {/* Profile identity summary */}
      <Card className="bg-gradient-to-br from-blue-50/80 via-white to-sky-50/60 dark:from-[#162238] dark:via-[#131C2E] dark:to-[#132036]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar src={data.profile.avatarUrl} name={data.profile.fullName} size="lg" />
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              {form.fullName}
            </h2>
            <p className="text-sm font-medium text-blue-700 dark:text-blue-300">{form.headline}</p>
            <p className="text-[13.5px] text-[#334155] dark:text-[#CBD5E1] leading-[1.5]">
              {form.location} · {form.experienceYears} · {form.targetRole}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Editable personal form */}
        <Card className="lg:col-span-7">
          <form onSubmit={handleSave} className="space-y-4">
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {t.profile.personalInfo}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field htmlFor="prof-name" label={t.profile.fullName}>
                <Input
                  id="prof-name"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                />
              </Field>
              <Field htmlFor="prof-headline" label={t.profile.headline}>
                <Input
                  id="prof-headline"
                  value={form.headline}
                  onChange={(e) => setForm({ ...form, headline: e.target.value })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field htmlFor="prof-email" label={t.profile.email}>
                <Input
                  id="prof-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Field>
              <Field htmlFor="prof-phone" label={t.profile.phone}>
                <Input
                  id="prof-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field htmlFor="prof-location" label={t.profile.location}>
                <Input
                  id="prof-location"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </Field>
              <Field htmlFor="prof-target" label={t.profile.targetRole}>
                <Input
                  id="prof-target"
                  value={form.targetRole}
                  onChange={(e) => setForm({ ...form, targetRole: e.target.value })}
                />
              </Field>
            </div>

            <Field htmlFor="prof-bio" label={t.profile.bio}>
              <Textarea
                id="prof-bio"
                rows={3}
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </Field>

            <div className="space-y-2">
              <label
                htmlFor="prof-skill"
                className="block text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]"
              >
                {t.profile.skills}
              </label>
              <Input
                id="prof-skill"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={addSkill}
                placeholder={t.profile.addSkillPlaceholder}
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {form.skills.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => removeSkill(skill)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-900/35 dark:hover:text-rose-300 transition-colors cursor-pointer"
                    title={t.common.delete}
                  >
                    <span>{skill}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <span className="text-xs text-[#15803D] dark:text-[#4ADE80]">
                {savedNotice ? t.profile.savedNotice : ''}
              </span>
              <Button variant="primary" type="submit">
                {t.profile.saveProfile}
              </Button>
            </div>
          </form>
        </Card>

        {/* Experience & Education */}
        <div className="lg:col-span-5 space-y-5">
          <Card className="space-y-4">
            <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
              {t.profile.experience}
            </h3>
            <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651]">
              {data.profile.experience.map((exp) => (
                <div key={exp.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5]">
                    {exp.role}
                  </p>
                  <p className="text-[13px] text-[#334155] dark:text-[#CBD5E1]">
                    {exp.company} · <span className="font-mono tabular-nums">{exp.period}</span>
                  </p>
                  <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] leading-[1.6] pt-0.5">
                    {exp.summary}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-4">
            <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
              {t.profile.education}
            </h3>
            <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651]">
              {data.profile.education.map((edu) => (
                <div key={edu.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5]">
                    {edu.degree}
                  </p>
                  <p className="text-[13px] text-[#334155] dark:text-[#CBD5E1]">{edu.institution}</p>
                  <p className="text-xs font-mono tabular-nums text-[#475569] dark:text-[#94A3B8]">
                    {edu.period} · {edu.grade}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <SampleNotice hasSampleItems={data.profile.origin === 'sample'} />
    </div>
  );
}
