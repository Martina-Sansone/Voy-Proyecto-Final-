import { ChevronDown, Eye } from "lucide-react";
import { Link } from "react-router-dom";
import styles from "./EditorialPanel.module.css";

export function EmptyPanel({ icon: Icon, title, text, action, heading: Heading = "h2" }) {
  const actionControl = action && (action.to
    ? <Link className={styles.action} to={action.to} state={action.state}>{action.label}</Link>
    : <button type="button" className={styles.action} onClick={action.onClick}>{action.label}</button>);

  return (
    <section className={`${styles.surface} ${styles.empty}`} aria-label={title}>
      <span className={styles.icon}><Icon size={22} aria-hidden="true" /></span>
      <Heading>{title}</Heading>
      {text && <p>{text}</p>}
      {actionControl}
    </section>
  );
}

export function PreviewPanel({ title, children, collapsible = false }) {
  const label = (
    <>
      <Eye size={18} aria-hidden="true" />
      <span>{title}</span>
    </>
  );
  return collapsible ? (
    <details className={`${styles.surface} ${styles.preview}`} open>
      <summary className={styles.previewHeading}>{label}<ChevronDown className={styles.chevron} size={17} aria-hidden="true" /></summary>
      <div className={styles.content} aria-label={title}>{children}</div>
    </details>
  ) : (
    <section className={`${styles.surface} ${styles.preview}`} aria-label={title}>
      <h2 className={styles.previewHeading}>{label}</h2>
      <div className={styles.content}>{children}</div>
    </section>
  );
}
