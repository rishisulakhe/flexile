# frozen_string_literal: true

class AddGithubPrUrlToInvoiceLineItems < ActiveRecord::Migration[8.0]
  def change
    add_column :invoice_line_items, :github_pr_url, :string

    add_index :invoice_line_items, :github_pr_url, where: "github_pr_url IS NOT NULL"
  end
end
