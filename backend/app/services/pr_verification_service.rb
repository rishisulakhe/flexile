# frozen_string_literal: true

class PrVerificationService
  def initialize(company:, current_user: nil)
    @company = company
    @current_user = current_user
  end

  def verify_pr(url:)
    parsed = GithubApi.parse_pr_url(url)
    return { error: "Invalid PR URL format" } unless parsed

    pr_data = GithubApi.fetch_pr(**parsed)
    return { error: "PR not found or repository is private" } unless pr_data

    unless pr_belongs_to_org?(pr_data)
      return { error: "PR is not from the connected GitHub organization" }
    end

    bounty_cents = extract_bounty(pr_data, parsed)
    paid_invoices = find_paid_invoices(url)

    {
      success: true,
      pr: {
        number: pr_data[:number],
        title: pr_data[:title],
        state: determine_state(pr_data),
        merged: pr_data[:merged],
        merged_at: pr_data[:merged_at],
        author: pr_data[:author],
        author_verified: author_verified?(pr_data[:author]),
        repo_owner: pr_data[:repo_owner],
        repo_name: pr_data[:repo_name],
        bounty_cents: bounty_cents,
        already_paid: paid_invoices.any?,
        paid_invoices: paid_invoices,
        html_url: pr_data[:html_url],
      },
    }
  end

  private
    def pr_belongs_to_org?(pr_data)
      return false unless @company.github_org_name.present?

      pr_data[:repo_owner]&.downcase == @company.github_org_name.downcase
    end

    def determine_state(pr_data)
      if pr_data[:merged]
        "merged"
      elsif pr_data[:state] == "closed"
        "closed"
      else
        "open"
      end
    end

    def author_verified?(pr_author)
      return true unless @current_user
      return false unless @current_user.github_username.present?

      @current_user.github_username.downcase == pr_author&.downcase
    end

    def extract_bounty(pr_data, parsed)
      bounty = GithubApi.extract_bounty_from_labels(pr_data[:labels])
      return bounty if bounty

      issue_data = GithubApi.fetch_issue(
        owner: parsed[:owner],
        repo: parsed[:repo],
        issue_number: pr_data[:number]
      )
      return nil unless issue_data

      GithubApi.extract_bounty_from_labels(issue_data["labels"] || [])
    end

    def find_paid_invoices(url)
      Invoice.joins(:invoice_line_items)
        .where(company_id: @company.id)
        .where(invoice_line_items: { github_pr_url: url })
        .where(status: Invoice::PAID_OR_PAYING_STATES)
        .distinct
        .pluck(:id, :invoice_number)
        .map { |id, number| { id: id.to_s, invoice_number: number } }
    end
end
