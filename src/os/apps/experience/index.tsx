/*
 * Experience: every role from the content model, in its order, as a real table.
 * Each role shows its summary under it. There is no expand step.
 */
import { useId } from 'react';
import { experience } from '../../../content/site';
import { getApp } from '../../registry';
import type { AppProps } from '../../types';
import './experience.css';

/** The visible caption. The count comes from the data. */
export function experienceCaption(count: number = experience.length): string {
  return `${count} ${count === 1 ? 'role' : 'roles'}, lead role first.`;
}

export default function ExperienceApp(_props: AppProps) {
  const captionId = useId();
  const titleId = useId();
  return (
    // The table holds no controls, so the section takes a Tab stop: keyboard users can scroll it.
    <section className="experience-app focus-inset" aria-labelledby={titleId} tabIndex={0}>
      <h2 id={titleId} className="visually-hidden">
        {getApp('experience').title}
      </h2>
      <table className="table experience-table" aria-labelledby={captionId}>
        <caption id={captionId} className="experience-caption">
          {experienceCaption()}
        </caption>
        <thead>
          <tr>
            <th scope="col">Role</th>
            <th scope="col">Organisation</th>
            <th scope="col">Dates</th>
          </tr>
        </thead>
        <tbody>
          {experience.map((item) => (
            <tr key={item.id}>
              <th scope="row">
                <span className="experience-role">{item.role}</span>
                <span className="experience-summary">{item.summary}</span>
              </th>
              <td>{item.organisation}</td>
              <td className="experience-dates">{item.dates ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
